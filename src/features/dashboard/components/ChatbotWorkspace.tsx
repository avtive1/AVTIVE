"use client";

import { useState, useTransition } from "react";
import {
  BellPlus,
  Bot,
  Check,
  Copy,
  Info,
  Loader2,
  RotateCcw,
  Send,
  User,
  X,
} from "lucide-react";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import type { AiChatMessage, AiProviderStatus } from "@/lib/providers/ai";
import { createPersonalReminderAction } from "../integrations.actions";
import type { NotificationRecord } from "../integrations.types";
import { DashboardToolShell } from "./DashboardToolShell";

type ChatbotWorkspaceProps = {
  profile: UserProfileBundle;
  aiStatus: AiProviderStatus;
  notifications: NotificationRecord[];
};

const QUICK_PROMPTS = [
  "Suggest concrete improvements to strengthen my Avtive profile and bio",
  "Draft a concise post-meeting follow-up message I can personalize",
  "Prepare a structured 30-minute client discovery meeting agenda",
  "Summarize my active workspace connections, meeting notes, and reminders",
  "How do I generate, customize, and download my Avtive QR code?",
  "Help me brainstorm practical networking talking points for a tech event",
];

/**
 * Feature 4: Versatile Avtive AI Assistant — Handles general questions, writing,
 * brainstorming, meeting preparation, profile improvement, and Avtive guidance
 * strictly isolated to the authenticated user's active workspace.
 */
export function ChatbotWorkspace({
  profile,
  aiStatus,
  notifications,
}: ChatbotWorkspaceProps) {
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  // Explicit confirmation-gated editable reminder draft panel
  const [showReminderDraft, setShowReminderDraft] = useState(false);
  const [remPersonName, setRemPersonName] = useState("");
  const [remTitle, setRemTitle] = useState("");
  const [remAt, setRemAt] = useState("");
  const [remFeedback, setRemFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isSavingReminder, startReminderTransition] = useTransition();

  // Immediately clear prior workspace chat history whenever the user switches workspaces
  // so earlier workspace messages never bleed into the newly active workspace context.
  const activeWorkspaceId = profile.activeWorkspace?.id ?? "personal";
  const [prevWorkspaceId, setPrevWorkspaceId] = useState(activeWorkspaceId);
  if (prevWorkspaceId !== activeWorkspaceId) {
    setPrevWorkspaceId(activeWorkspaceId);
    setMessages([]);
    setError(null);
    setCopiedIndex(null);
    setRemFeedback(null);
  }

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    setError(null);
    const previousMessages = messages;
    const nextHistory = [
      ...previousMessages,
      { role: "user" as const, content: trimmed },
    ];
    setMessages(nextHistory);
    setInput("");
    setLoading(true);

    try {
      const response = await fetch("/api/dashboard/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          history: previousMessages.slice(-12).map((msg) => ({
            role: msg.role,
            content: msg.content.slice(0, 12000),
          })),
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        reply?: string;
        error?: string;
      } | null;

      if (!response.ok || !payload?.reply) {
        setMessages(previousMessages);
        setInput(trimmed);
        setError(
          payload?.error ||
            "Could not get a response from the Avtive AI assistant."
        );
        return;
      }

      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: payload.reply! },
      ]);
    } catch {
      setMessages(previousMessages);
      setInput(trimmed);
      setError("Network error while contacting the Avtive assistant.");
    } finally {
      setLoading(false);
    }
  };

  const handleCopyReply = async (content: string, index: number) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedIndex(index);
      setTimeout(() => setCopiedIndex(null), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleConfirmReminder = (e: React.FormEvent) => {
    e.preventDefault();
    setRemFeedback(null);
    startReminderTransition(async () => {
      try {
        const result = await createPersonalReminderAction({
          personName: remPersonName,
          title: remTitle,
          remindAt: remAt,
        });
        if (!result.ok) {
          setRemFeedback({ type: "error", text: result.message });
          return;
        }
        setRemPersonName("");
        setRemTitle("");
        setRemAt("");
        setRemFeedback({ type: "success", text: result.message });
      } catch {
        setRemFeedback({
          type: "error",
          text: "Could not schedule reminder right now.",
        });
      }
    });
  };

  return (
    <DashboardToolShell
      profile={profile}
      notifications={notifications}
      title="Avtive AI Assistant"
      subtitle="Ask general questions, draft follow-ups, prepare meeting agendas, brainstorm ideas, or get help with your Avtive workspace."
      badge={
        aiStatus.configured && aiStatus.provider
          ? `Connected (${aiStatus.provider})`
          : "AI Provider Awaiting Key"
      }
    >
      {!aiStatus.configured ? (
        <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-3 text-xs text-blue-900">
          <Info className="mt-0.5 size-4 shrink-0 text-[#335CFF]" />
          <p>
            <strong>AI provider credentials required:</strong> Configure{" "}
            <code>GEMINI_API_KEY</code> or <code>OPENAI_API_KEY</code> on the
            server to activate live AI responses. The assistant never simulates
            answers or claims actions it did not execute.
          </p>
        </div>
      ) : null}

      <div className="flex min-h-[540px] flex-col rounded-2xl border border-gray-200 bg-white shadow-2xs">
        {/* Assistant utility bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-4 py-3 sm:px-5">
          <p className="text-xs text-gray-500">
            Active context:{" "}
            <span className="font-semibold text-gray-800">
              {profile.activeWorkspace?.name ?? profile.workspaceName}
            </span>{" "}
            (strictly private to your account)
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setShowReminderDraft((v) => !v);
                setRemFeedback(null);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              <BellPlus className="size-3.5 text-[#335CFF]" />
              <span>Prepare Reminder</span>
            </button>
            {messages.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setMessages([]);
                  setError(null);
                }}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-medium text-gray-600 hover:bg-gray-50"
              >
                <RotateCcw className="size-3" />
                <span>New Chat</span>
              </button>
            ) : null}
          </div>
        </div>

        {/* Optional confirmation-gated editable reminder drawer */}
        {showReminderDraft ? (
          <form
            onSubmit={handleConfirmReminder}
            className="border-b border-blue-100 bg-blue-50/40 px-4 py-3.5 sm:px-5"
          >
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-gray-900">
                Editable Reminder Request (Saved Only When You Confirm)
              </p>
              <button
                type="button"
                aria-label="Close reminder draft"
                onClick={() => setShowReminderDraft(false)}
                className="rounded-md p-1 text-gray-400 hover:bg-white hover:text-gray-700"
              >
                <X className="size-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <input
                type="text"
                required
                value={remPersonName}
                onChange={(e) => setRemPersonName(e.target.value)}
                placeholder="Person name *"
                className="h-9 rounded-lg border border-gray-200 bg-white px-3 text-xs text-gray-800 focus:border-[#335CFF] focus:outline-none"
              />
              <input
                type="text"
                value={remTitle}
                onChange={(e) => setRemTitle(e.target.value)}
                placeholder="Reminder note (optional)"
                className="h-9 rounded-lg border border-gray-200 bg-white px-3 text-xs text-gray-800 focus:border-[#335CFF] focus:outline-none"
              />
              <input
                type="datetime-local"
                required
                value={remAt}
                onChange={(e) => setRemAt(e.target.value)}
                aria-label="Reminder date and time"
                className="h-9 rounded-lg border border-gray-200 bg-white px-3 text-xs text-gray-800 focus:border-[#335CFF] focus:outline-none"
              />
            </div>
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              {remFeedback ? (
                <p
                  role="status"
                  className={`text-xs ${
                    remFeedback.type === "success"
                      ? "text-emerald-700"
                      : "text-red-700"
                  }`}
                >
                  {remFeedback.text}
                </p>
              ) : (
                <span className="text-[11px] text-gray-500">
                  Review all details before confirming.
                </span>
              )}
              <button
                type="submit"
                disabled={isSavingReminder}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#335CFF] px-3.5 text-xs font-medium text-white hover:bg-[#294EE0] disabled:opacity-60"
              >
                {isSavingReminder ? "Scheduling..." : "Confirm & Schedule"}
              </button>
            </div>
          </form>
        ) : null}

        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
          {messages.length === 0 ? (
            <div className="mx-auto max-w-xl py-6 text-center">
              <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                <Bot className="size-6" />
              </div>
              <h3 className="text-base font-semibold text-gray-900">
                Hi {profile.firstName}, what can I help you with today?
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-gray-500">
                Ask general questions, draft messages, brainstorm ideas, prepare
                meeting agendas, or ask about your own Avtive profile,
                connections, notes, and reminders.
              </p>

              <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendMessage(prompt)}
                    className="rounded-xl border border-gray-200 bg-[#F9FAFB] px-3 py-2.5 text-left text-xs font-medium text-gray-700 transition-colors hover:border-blue-200 hover:bg-blue-50/50 hover:text-[#335CFF]"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg, index) => (
              <div
                key={`${msg.role}-${index}`}
                className={`flex items-start gap-3 ${
                  msg.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                {msg.role === "assistant" ? (
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                    <Bot className="size-4" />
                  </div>
                ) : null}

                <div className="max-w-[85%] space-y-1 sm:max-w-[80%]">
                  <div
                    className={`whitespace-pre-wrap break-words rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                      msg.role === "user"
                        ? "bg-[#335CFF] text-white"
                        : "border border-gray-100 bg-[#F9FAFB] text-gray-800"
                    }`}
                  >
                    {msg.content}
                  </div>
                  {msg.role === "assistant" ? (
                    <div className="flex items-center gap-2 pl-1">
                      <button
                        type="button"
                        onClick={() => void handleCopyReply(msg.content, index)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-gray-400 hover:text-gray-700"
                      >
                        {copiedIndex === index ? (
                          <>
                            <Check className="size-3 text-emerald-600" />
                            <span className="text-emerald-600">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="size-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  ) : null}
                </div>

                {msg.role === "user" ? (
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-blue-50 text-[#335CFF]">
                    <User className="size-4" />
                  </div>
                ) : null}
              </div>
            ))
          )}

          {loading ? (
            <div className="flex items-center gap-2 text-xs text-gray-500">
              <Loader2 className="size-4 animate-spin text-[#335CFF]" />
              <span>Thinking...</span>
            </div>
          ) : null}

          {error ? (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
            >
              {error}
            </p>
          ) : null}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="flex items-center gap-2 border-t border-gray-100 p-4"
        >
          <input
            type="text"
            value={input}
            maxLength={4000}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask anything — writing, brainstorming, meeting prep, or your Avtive workspace..."
            className="h-10 min-w-0 flex-1 rounded-xl border border-gray-200 px-3.5 text-sm text-gray-800 focus:border-[#335CFF] focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[#335CFF] px-4 text-sm font-medium text-white hover:bg-[#294EE0] disabled:opacity-55"
          >
            <Send className="size-4" />
            <span>Send</span>
          </button>
        </form>
      </div>
    </DashboardToolShell>
  );
}
