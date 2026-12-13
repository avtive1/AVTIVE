"use client";

import { useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import {
  CheckCircle2,
  FileText,
  FileUp,
  Info,
  Link2,
  Loader2,
  Mic,
  Pencil,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { ConnectionRecord } from "@/features/leads/leads.types";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import type {
  AiProviderStatus,
  StructuredMeetingNotes,
} from "@/lib/providers/ai";
import type {
  OtterConversationDetail,
  OtterConversationListItem,
  OtterProviderStatus,
} from "@/lib/providers/otter";
import {
  deleteMeetingNoteAction,
  saveMeetingNoteAction,
} from "../integrations.actions";
import type {
  MeetingNoteRecord,
  NotificationRecord,
} from "../integrations.types";
import { DashboardToolShell } from "./DashboardToolShell";

type SmartNotesWorkspaceProps = {
  profile: UserProfileBundle;
  initialNotes: MeetingNoteRecord[];
  connections: ConnectionRecord[];
  aiStatus: AiProviderStatus;
  otterStatus: OtterProviderStatus;
  tablesReady: boolean;
  notifications: NotificationRecord[];
};

const EMPTY_STRUCTURED: StructuredMeetingNotes = {
  summary: "",
  keyPoints: [],
  actionItems: [],
  decisions: [],
  followUpQuestions: [],
};

function linesToArray(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.replace(/^[-*•]\s*/, "").trim())
    .filter(Boolean);
}

function arrayToLines(items: string[]): string {
  return items.join("\n");
}

const subscribeHydration = () => () => {};

function todayDateInput(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/**
 * Feature 2: Smart Notes — Enter or upload meeting transcripts, generate AI structured notes
 * when an AI provider is configured, and review/edit/save notes privately per user & meeting.
 */
export function SmartNotesWorkspace({
  profile,
  initialNotes,
  connections,
  aiStatus,
  otterStatus,
  tablesReady,
  notifications,
}: SmartNotesWorkspaceProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const otterFileInputRef = useRef<HTMLInputElement | null>(null);
  const [notes, setNotes] = useState<MeetingNoteRecord[]>(initialNotes);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Otter.ai panel state
  const [otterRecordingUrl, setOtterRecordingUrl] = useState("");
  const [otterConvId, setOtterConvId] = useState("");
  const [otterList, setOtterList] = useState<OtterConversationListItem[]>([]);
  const [otterBusy, setOtterBusy] = useState(false);
  const [otterFeedback, setOtterFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [title, setTitle] = useState("");
  const [meetingDateInput, setMeetingDateInput] = useState<string | null>(null);
  const isClient = useSyncExternalStore(
    subscribeHydration,
    () => true,
    () => false
  );
  const defaultMeetingDate = useMemo(
    () => (isClient ? todayDateInput() : ""),
    [isClient]
  );
  const meetingDate = meetingDateInput ?? defaultMeetingDate;
  const setMeetingDate = (value: string) => setMeetingDateInput(value);
  const [connectionId, setConnectionId] = useState<string>("");
  const [rawInput, setRawInput] = useState("");

  const [summary, setSummary] = useState("");
  const [keyPointsText, setKeyPointsText] = useState("");
  const [actionItemsText, setActionItemsText] = useState("");
  const [decisionsText, setDecisionsText] = useState("");
  const [followUpsText, setFollowUpsText] = useState("");
  const [providerUsed, setProviderUsed] = useState<string>("manual");

  const [generating, setGenerating] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const [prevInitialNotes, setPrevInitialNotes] = useState(initialNotes);
  if (prevInitialNotes !== initialNotes) {
    setPrevInitialNotes(initialNotes);
    setNotes(initialNotes);
  }

  const resetForm = () => {
    setEditingId(null);
    setTitle("");
    setMeetingDate(todayDateInput());
    setConnectionId("");
    setRawInput("");
    setSummary("");
    setKeyPointsText("");
    setActionItemsText("");
    setDecisionsText("");
    setFollowUpsText("");
    setProviderUsed("manual");
  };

  const handleUploadTextFile = async (file: File | null, isOtterExport = false) => {
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    if (otterFileInputRef.current) {
      otterFileInputRef.current.value = "";
    }
    if (!file) return;
    if (file.size > 200_000) {
      setFeedback({
        type: "error",
        text: "Meeting transcript text file must be under 200 KB.",
      });
      return;
    }
    const text = await file.text();
    const cleaned = text.replace(/\r\n/g, "\n").trim();
    if (!cleaned) {
      setFeedback({
        type: "error",
        text: "The selected transcript file is empty.",
      });
      return;
    }

    setRawInput(cleaned.slice(0, 15000));
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, ""));
    }
    if (isOtterExport) {
      setProviderUsed("otter_manual");
      setOtterFeedback({
        type: "success",
        text: `Loaded Otter transcript "${file.name}" preserving speaker names and timestamps. Click "Generate Structured Notes with AI" or edit and save below.`,
      });
    }
  };

  const applyOtterConversationToEditor = (conv: OtterConversationDetail) => {
    if (conv.title) setTitle(conv.title);
    if (conv.createdAt) {
      const parsedDate = new Date(conv.createdAt);
      if (!Number.isNaN(parsedDate.getTime())) {
        setMeetingDate(parsedDate.toISOString().slice(0, 10));
      }
    }
    if (conv.transcriptText) {
      setRawInput(conv.transcriptText.slice(0, 15000));
    }
    if (conv.summary) setSummary(conv.summary);
    if (conv.insights.length > 0) setKeyPointsText(arrayToLines(conv.insights));
    if (conv.actionItems.length > 0) {
      setActionItemsText(arrayToLines(conv.actionItems));
    }
    setProviderUsed("otter");
    setOtterFeedback({
      type: "success",
      text: `Imported "${conv.title}" from Otter.ai. Review, refine with AI if desired, and click Save Meeting Notes.`,
    });
  };

  const handleOtterSubmitRecording = async () => {
    setOtterFeedback(null);
    if (!otterRecordingUrl.trim()) {
      setOtterFeedback({
        type: "error",
        text: "Enter an accessible audio or video recording URL first.",
      });
      return;
    }
    setOtterBusy(true);
    try {
      const res = await fetch("/api/dashboard/smart-notes/otter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit_recording",
          audioUrl: otterRecordingUrl.trim(),
          title: title.trim() || undefined,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        conversationId?: string;
        status?: string;
        error?: string;
      } | null;
      if (!res.ok || !json?.ok) {
        setOtterFeedback({
          type: "error",
          text: json?.error || "Unable to submit recording to Otter.ai.",
        });
        return;
      }
      setOtterConvId(json.conversationId ?? "");
      setOtterRecordingUrl("");
      setOtterFeedback({
        type: "success",
        text: `Submitted to Otter.ai (Conversation ID: ${json.conversationId}, status: ${json.status}). Fetch it once transcription completes.`,
      });
    } catch {
      setOtterFeedback({
        type: "error",
        text: "Network error contacting Otter.ai API.",
      });
    } finally {
      setOtterBusy(false);
    }
  };

  const handleOtterFetchConversation = async (idToFetch: string) => {
    setOtterFeedback(null);
    if (!idToFetch.trim()) {
      setOtterFeedback({
        type: "error",
        text: "Enter an Otter conversation ID to import.",
      });
      return;
    }
    setOtterBusy(true);
    try {
      const res = await fetch("/api/dashboard/smart-notes/otter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "fetch_conversation",
          conversationId: idToFetch.trim(),
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        conversation?: OtterConversationDetail;
        error?: string;
      } | null;
      if (!res.ok || !json?.conversation) {
        setOtterFeedback({
          type: "error",
          text: json?.error || "Unable to fetch Otter conversation.",
        });
        return;
      }
      applyOtterConversationToEditor(json.conversation);
    } catch {
      setOtterFeedback({
        type: "error",
        text: "Network error contacting Otter.ai API.",
      });
    } finally {
      setOtterBusy(false);
    }
  };

  const handleOtterLoadList = async () => {
    setOtterFeedback(null);
    setOtterBusy(true);
    try {
      const res = await fetch("/api/dashboard/smart-notes/otter?list=1");
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        conversations?: OtterConversationListItem[];
        error?: string;
      } | null;
      if (!res.ok || !json?.conversations) {
        setOtterFeedback({
          type: "error",
          text: json?.error || "Unable to list Otter conversations.",
        });
        return;
      }
      setOtterList(json.conversations);
      if (json.conversations.length === 0) {
        setOtterFeedback({
          type: "success",
          text: "No Otter conversations found for this Enterprise API key yet.",
        });
      }
    } catch {
      setOtterFeedback({
        type: "error",
        text: "Network error loading Otter conversations.",
      });
    } finally {
      setOtterBusy(false);
    }
  };

  const handleGenerateAi = async () => {
    setFeedback(null);
    if (!title.trim() || rawInput.trim().length < 10) {
      setFeedback({
        type: "error",
        text: "Enter a meeting title and at least 10 characters of meeting content first.",
      });
      return;
    }

    setGenerating(true);
    try {
      const selectedConn = connections.find((c) => c.id === connectionId);
      const response = await fetch("/api/dashboard/smart-notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          rawInput: rawInput.trim(),
          connectionName: selectedConn?.contactName ?? null,
        }),
      });

      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        provider?: string;
        notes?: StructuredMeetingNotes;
        error?: string;
      } | null;

      if (!response.ok || !data?.notes) {
        setFeedback({
          type: "error",
          text:
            data?.error ||
            "Could not generate AI notes. You can still edit and save structured notes manually.",
        });
        return;
      }

      setSummary(data.notes.summary);
      setKeyPointsText(arrayToLines(data.notes.keyPoints));
      setActionItemsText(arrayToLines(data.notes.actionItems));
      setDecisionsText(arrayToLines(data.notes.decisions));
      setFollowUpsText(arrayToLines(data.notes.followUpQuestions));
      setProviderUsed(data.provider || "ai");
      setFeedback({
        type: "success",
        text: `Generated structured notes using ${data.provider}. Review and edit below, then click Save Notes.`,
      });
    } catch {
      setFeedback({
        type: "error",
        text: "Network error contacting Smart Notes API.",
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleSave = (event: React.FormEvent) => {
    event.preventDefault();
    setFeedback(null);

    const structured: StructuredMeetingNotes = {
      summary: summary.trim(),
      keyPoints: linesToArray(keyPointsText),
      actionItems: linesToArray(actionItemsText),
      decisions: linesToArray(decisionsText),
      followUpQuestions: linesToArray(followUpsText),
    };

    const effectiveDate = meetingDate || todayDateInput();

    startTransition(async () => {
      try {
        const result = await saveMeetingNoteAction({
          id: editingId ?? undefined,
          title: title.trim(),
          meetingDate: effectiveDate,
          connectionId: connectionId || null,
          rawInput: rawInput.trim(),
          structuredNotes: structured,
          providerUsed,
        });

        if (!result.ok) {
          setFeedback({ type: "error", text: result.message });
          return;
        }

        const selectedConn = connections.find((c) => c.id === connectionId);
        const nowIso = new Date().toISOString();
        const savedRecord: MeetingNoteRecord = {
          id: result.id ?? editingId ?? `local-${Date.now()}`,
          connectionId: connectionId || null,
          connectionName: selectedConn?.contactName ?? null,
          title: title.trim(),
          meetingDate: new Date(effectiveDate).toISOString(),
          rawInput: rawInput.trim(),
          structuredNotes: structured,
          providerUsed,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        setNotes((prev) =>
          editingId
            ? prev.map((n) => (n.id === editingId ? savedRecord : n))
            : [savedRecord, ...prev]
        );
        resetForm();
        setFeedback({ type: "success", text: result.message });
      } catch {
        setFeedback({
          type: "error",
          text: "Could not save meeting notes. Please try again.",
        });
      }
    });
  };

  const handleLoadForEdit = (note: MeetingNoteRecord) => {
    setEditingId(note.id);
    setTitle(note.title);
    setMeetingDate(note.meetingDate.slice(0, 10));
    setConnectionId(note.connectionId ?? "");
    setRawInput(note.rawInput);
    const s = note.structuredNotes ?? EMPTY_STRUCTURED;
    setSummary(s.summary);
    setKeyPointsText(arrayToLines(s.keyPoints));
    setActionItemsText(arrayToLines(s.actionItems));
    setDecisionsText(arrayToLines(s.decisions));
    setFollowUpsText(arrayToLines(s.followUpQuestions));
    setProviderUsed(note.providerUsed ?? "manual");
    setFeedback(null);
  };

  const handleDelete = (noteId: string) => {
    setFeedback(null);
    startTransition(async () => {
      try {
        const res = await deleteMeetingNoteAction(noteId);
        if (res.ok) {
          setNotes((prev) => prev.filter((n) => n.id !== noteId));
          if (editingId === noteId) resetForm();
          setFeedback({ type: "success", text: res.message });
        } else {
          setFeedback({ type: "error", text: res.message });
        }
      } catch {
        setFeedback({
          type: "error",
          text: "Could not delete meeting note. Please try again.",
        });
      }
    });
  };

  return (
    <DashboardToolShell
      profile={profile}
      notifications={notifications}
      title="Smart Notes"
      subtitle="Capture meeting transcripts, generate structured summaries via your configured AI provider, and edit/save privately."
      badge={
        aiStatus.configured && aiStatus.provider
          ? `AI Ready (${aiStatus.provider})`
          : "AI Provider Awaiting Key"
      }
    >
      {!tablesReady ? (
        <div
          role="status"
          className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
        >
          Meeting notes database tables are not available in Supabase yet.
          Saving notes will activate once database setup completes.
        </div>
      ) : null}

      {!aiStatus.configured ? (
        <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-3 text-xs text-blue-900">
          <Info className="mt-0.5 size-4 shrink-0 text-[#335CFF]" />
          <p>
            <strong>AI provider not configured:</strong> Add{" "}
            <code>GEMINI_API_KEY</code> or <code>OPENAI_API_KEY</code> on the
            server to enable AI note structuring. Avtive never fabricates AI
            summaries — you can still enter and save manual structured meeting
            notes below.
          </p>
        </div>
      ) : null}

      {/* Otter.ai Meeting Transcription Integration Panel (Phase 9) */}
      <section className="mb-6 rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#335CFF]">
              <Mic className="size-4" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-gray-900">
                  Otter.ai Transcript Import
                </h3>
                {otterStatus.configured ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                    <CheckCircle2 className="size-3" />
                    <span>Enterprise API Configured</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-gray-600">
                    <span>Direct API Unavailable</span>
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-gray-500">
                {otterStatus.configured
                  ? "Submit a recording URL or fetch a completed Otter conversation directly into Smart Notes."
                  : "Direct Otter.ai Public API access requires an Otter Enterprise workspace with admin API credentials (OTTER_API_KEY / OTTER_WEBHOOK_SECRET). You can still upload an exported Otter .txt transcript or paste it directly below."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={otterFileInputRef}
              type="file"
              accept=".txt,.md,text/plain,text/markdown"
              className="hidden"
              onChange={(e) =>
                void handleUploadTextFile(e.target.files?.[0] ?? null, true)
              }
            />
            <button
              type="button"
              onClick={() => otterFileInputRef.current?.click()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              <FileUp className="size-3.5 text-[#335CFF]" />
              <span>Upload Otter .txt</span>
            </button>
            {otterStatus.configured ? (
              <button
                type="button"
                disabled={otterBusy}
                onClick={() => void handleOtterLoadList()}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-blue-200 bg-[#EEF2FF] px-3 text-xs font-medium text-[#335CFF] hover:bg-[#E0E7FF] disabled:opacity-60"
              >
                <RefreshCw
                  className={`size-3.5 ${otterBusy ? "animate-spin" : ""}`}
                />
                <span>Load Recent Otter Meetings</span>
              </button>
            ) : null}
          </div>
        </div>

        {otterStatus.configured ? (
          <div className="mt-4 grid grid-cols-1 gap-3 border-t border-gray-100 pt-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="otter-recording-url"
                className="text-[11px] font-medium text-gray-700"
              >
                Submit Audio/Video Recording URL to Otter.ai
              </label>
              <div className="flex gap-2">
                <input
                  id="otter-recording-url"
                  type="url"
                  value={otterRecordingUrl}
                  onChange={(e) => setOtterRecordingUrl(e.target.value)}
                  placeholder="https://example.com/meeting-recording.mp3"
                  className="h-9 min-w-0 flex-1 rounded-lg border border-gray-200 px-3 text-xs text-gray-800 focus:border-[#335CFF] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={otterBusy}
                  onClick={() => void handleOtterSubmitRecording()}
                  className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-[#335CFF] px-3 text-xs font-medium text-white hover:bg-[#294EE0] disabled:opacity-60"
                >
                  <Link2 className="size-3.5" />
                  <span>Transcribe</span>
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="otter-conv-id"
                className="text-[11px] font-medium text-gray-700"
              >
                Import Completed Otter Conversation by ID
              </label>
              <div className="flex gap-2">
                <input
                  id="otter-conv-id"
                  type="text"
                  value={otterConvId}
                  onChange={(e) => setOtterConvId(e.target.value)}
                  placeholder="Otter conversation ID"
                  className="h-9 min-w-0 flex-1 rounded-lg border border-gray-200 px-3 text-xs text-gray-800 focus:border-[#335CFF] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={otterBusy}
                  onClick={() => void handleOtterFetchConversation(otterConvId)}
                  className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-gray-200 bg-white px-3 text-xs font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-60"
                >
                  <span>Import</span>
                </button>
              </div>
            </div>

            {otterList.length > 0 ? (
              <div className="space-y-1.5 md:col-span-2">
                <p className="text-[11px] font-semibold text-gray-600">
                  Recent Otter Conversations
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {otterList.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      disabled={otterBusy}
                      onClick={() => void handleOtterFetchConversation(item.id)}
                      className="flex items-center justify-between gap-2 rounded-lg border border-gray-200 bg-[#F9FAFB] px-3 py-2 text-left text-xs hover:border-[#335CFF] hover:bg-blue-50/40"
                    >
                      <span className="truncate font-medium text-gray-900">
                        {item.title}
                      </span>
                      <span className="shrink-0 rounded bg-white px-1.5 py-0.5 text-[10px] text-gray-500 capitalize">
                        {item.status}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {otterFeedback ? (
          <p
            role="status"
            className={`mt-3 rounded-lg border px-3 py-2 text-xs ${
              otterFeedback.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {otterFeedback.text}
          </p>
        ) : null}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Editor & AI Structuring Panel */}
        <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs sm:p-6 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-gray-900">
              {editingId ? "Edit Saved Meeting Note" : "New Meeting Note"}
            </h3>
            {editingId ? (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-medium text-[#335CFF] hover:underline"
              >
                + Start New Note
              </button>
            ) : null}
          </div>

          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label
                  htmlFor="note-title"
                  className="text-xs font-medium text-gray-700"
                >
                  Meeting Title <span className="text-[#335CFF]">*</span>
                </label>
                <input
                  id="note-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Q4 Partnership Discussion"
                  className="h-10 w-full rounded-lg border border-gray-200 px-3 text-sm text-gray-800 focus:border-[#335CFF] focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="note-date"
                  className="text-xs font-medium text-gray-700"
                >
                  Meeting Date
                </label>
                <input
                  id="note-date"
                  type="date"
                  value={meetingDate}
                  onChange={(e) => setMeetingDate(e.target.value)}
                  className="h-10 w-full rounded-lg border border-gray-200 px-3 text-sm text-gray-800 focus:border-[#335CFF] focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="note-connection"
                className="text-xs font-medium text-gray-700"
              >
                Link to Connection (optional)
              </label>
              <select
                id="note-connection"
                value={connectionId}
                onChange={(e) => setConnectionId(e.target.value)}
                className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm text-gray-800 focus:border-[#335CFF] focus:outline-none"
              >
                <option value="">No linked connection</option>
                {connections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.contactName}
                    {c.contactCompany ? ` (${c.contactCompany})` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="note-raw"
                  className="text-xs font-medium text-gray-700"
                >
                  Meeting Transcript / Raw Notes{" "}
                  <span className="text-[#335CFF]">*</span>
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".txt,.md,text/plain,text/markdown"
                  className="hidden"
                  onChange={(e) =>
                    void handleUploadTextFile(e.target.files?.[0] ?? null)
                  }
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#335CFF] hover:underline"
                >
                  <FileUp className="size-3.5" />
                  <span>Upload .txt / .md</span>
                </button>
              </div>

              <textarea
                id="note-raw"
                rows={5}
                required
                value={rawInput}
                onChange={(e) => setRawInput(e.target.value)}
                placeholder="Paste your meeting transcript or bullet notes here..."
                className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-800 focus:border-[#335CFF] focus:outline-none"
              />
            </div>

            <button
              type="button"
              disabled={generating || !rawInput.trim() || !title.trim()}
              onClick={() => void handleGenerateAi()}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-blue-200 bg-[#EEF2FF] text-xs font-semibold text-[#335CFF] transition-colors hover:bg-[#E0E7FF] disabled:opacity-55"
            >
              {generating ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  <span>Generating Structured Notes...</span>
                </>
              ) : (
                <>
                  <Sparkles className="size-4" />
                  <span>Generate Structured Notes with AI</span>
                </>
              )}
            </button>

            {/* Editable Structured Notes Fields */}
            <div className="space-y-3 rounded-xl border border-gray-100 bg-[#F9FAFB] p-4">
              <p className="text-xs font-semibold text-gray-800">
                Structured Notes (Editable Before Saving)
              </p>

              <div className="space-y-1">
                <label
                  htmlFor="note-summary"
                  className="text-[11px] font-medium text-gray-600"
                >
                  Summary
                </label>
                <textarea
                  id="note-summary"
                  rows={2}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Concise meeting summary"
                  className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs text-gray-800 focus:border-[#335CFF] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label
                    htmlFor="note-keypoints"
                    className="text-[11px] font-medium text-gray-600"
                  >
                    Key Points (one per line)
                  </label>
                  <textarea
                    id="note-keypoints"
                    rows={3}
                    value={keyPointsText}
                    onChange={(e) => setKeyPointsText(e.target.value)}
                    placeholder="Key takeaway 1"
                    className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs text-gray-800 focus:border-[#335CFF] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="note-actions"
                    className="text-[11px] font-medium text-gray-600"
                  >
                    Action Items (one per line)
                  </label>
                  <textarea
                    id="note-actions"
                    rows={3}
                    value={actionItemsText}
                    onChange={(e) => setActionItemsText(e.target.value)}
                    placeholder="Send proposal by Friday"
                    className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs text-gray-800 focus:border-[#335CFF] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label
                    htmlFor="note-decisions"
                    className="text-[11px] font-medium text-gray-600"
                  >
                    Decisions (one per line)
                  </label>
                  <textarea
                    id="note-decisions"
                    rows={2}
                    value={decisionsText}
                    onChange={(e) => setDecisionsText(e.target.value)}
                    className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs text-gray-800 focus:border-[#335CFF] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="note-followups"
                    className="text-[11px] font-medium text-gray-600"
                  >
                    Follow-up Questions (one per line)
                  </label>
                  <textarea
                    id="note-followups"
                    rows={2}
                    value={followUpsText}
                    onChange={(e) => setFollowUpsText(e.target.value)}
                    className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs text-gray-800 focus:border-[#335CFF] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {feedback ? (
              <p
                role="status"
                className={`rounded-lg border px-3 py-2 text-xs ${
                  feedback.type === "success"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-red-200 bg-red-50 text-red-700"
                }`}
              >
                {feedback.text}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={isPending || !title.trim() || !rawInput.trim()}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#335CFF] text-sm font-medium text-white hover:bg-[#294EE0] disabled:opacity-60"
            >
              <Save className="size-4" />
              <span>
                {isPending
                  ? "Saving..."
                  : editingId
                    ? "Update Meeting Notes"
                    : "Save Meeting Notes"}
              </span>
            </button>
          </form>
        </section>

        {/* Saved Notes Library */}
        <aside className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs sm:p-6 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileText className="size-4 text-sky-600" />
              <h3 className="text-sm font-semibold text-gray-900">
                Saved Meeting Notes
              </h3>
            </div>
            <span className="text-xs text-gray-400">{notes.length} saved</span>
          </div>

          {notes.length === 0 ? (
            <div className="mt-5 rounded-xl border border-dashed border-gray-200 bg-[#F9FAFB] px-4 py-12 text-center text-xs text-gray-500">
              No meeting notes saved yet. Your notes are private to your account.
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {notes.map((note) => (
                <article
                  key={note.id}
                  className="rounded-xl border border-gray-100 bg-[#F9FAFB] p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="truncate text-sm font-semibold text-gray-900">
                        {note.title}
                      </h4>
                      <p className="mt-0.5 text-[11px] text-gray-500">
                        {new Date(note.meetingDate).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                          timeZone: "UTC",
                        })}
                        {note.connectionName ? ` · ${note.connectionName}` : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Edit ${note.title}`}
                        onClick={() => handleLoadForEdit(note)}
                        className="inline-flex size-7 items-center justify-center rounded-md text-gray-500 hover:bg-white hover:text-[#335CFF]"
                      >
                        <Pencil className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${note.title}`}
                        disabled={isPending}
                        onClick={() => handleDelete(note.id)}
                        className="inline-flex size-7 items-center justify-center rounded-md text-gray-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </div>
                  {note.structuredNotes.summary ? (
                    <p className="mt-2 text-xs leading-relaxed text-gray-600">
                      {note.structuredNotes.summary}
                    </p>
                  ) : null}
                  {note.structuredNotes.actionItems.length > 0 ? (
                    <ul className="mt-2 list-disc space-y-0.5 pl-4 text-[11px] text-gray-600">
                      {note.structuredNotes.actionItems.slice(0, 3).map((a) => (
                        <li key={a}>{a}</li>
                      ))}
                    </ul>
                  ) : null}
                </article>
              ))}
            </div>
          )}
        </aside>
      </div>
    </DashboardToolShell>
  );
}
