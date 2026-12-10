"use client";

import { useRef, useState, useTransition } from "react";
import {
  FileText,
  FileUp,
  Info,
  Loader2,
  Pencil,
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
  tablesReady,
  notifications,
}: SmartNotesWorkspaceProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [notes, setNotes] = useState<MeetingNoteRecord[]>(initialNotes);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [meetingDate, setMeetingDate] = useState(todayDateInput);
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

  const handleUploadTextFile = async (file: File | null) => {
    if (!file) return;
    if (file.size > 200_000) {
      setFeedback({
        type: "error",
        text: "Meeting transcript text file must be under 200 KB.",
      });
      return;
    }
    const text = await file.text();
    setRawInput(text.slice(0, 15000));
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, ""));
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

    startTransition(async () => {
      const result = await saveMeetingNoteAction({
        id: editingId ?? undefined,
        title: title.trim(),
        meetingDate,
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
        meetingDate: new Date(meetingDate).toISOString(),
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
    startTransition(async () => {
      const res = await deleteMeetingNoteAction(noteId);
      if (res.ok) {
        setNotes((prev) => prev.filter((n) => n.id !== noteId));
        if (editingId === noteId) resetForm();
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
          Stage 5 SQL migration (
          <code>20261210102522_individual_dashboard_integrations.sql</code>) is
          awaiting remote push approval before meeting notes can save to Supabase.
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
