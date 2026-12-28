"use client";

import { useState } from "react";
import {
  Bot,
  Check,
  Copy,
  Info,
  Loader2,
  RotateCcw,
  Send,
  User,
} from "lucide-react";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import type { AiChatMessage, AiProviderStatus } from "@/lib/providers/ai";
import type { NotificationRecord } from "../integrations.types";
import { DashboardToolShell } from "./DashboardToolShell";

type ChatbotWorkspaceProps = {
  profile: UserProfileBundle;
  aiStatus: AiProviderStatus;
  notifications: NotificationRecord[];
};

/**
 * Feature 4: Minimal Avtive AI Assistant — Single clean input line, conversation
 * history, loading/error states, strictly isolated to the active workspace.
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

  // Immediately clear prior workspace chat history whenever the user switches workspaces
  // so earlier workspace messages never bleed into the newly active workspace context.
  const activeWorkspaceId = profile.activeWorkspace?.id ?? "personal";
  const [prevWorkspaceId, setPrevWorkspaceId] = useState(activeWorkspaceId);
  if (prevWorkspaceId !== activeWorkspaceId) {
    setPrevWorkspaceId(activeWorkspaceId);
    setMessages([]);
    setError(null);
    setCopiedIndex(null);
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

  return (
    <DashboardToolShell
      profile={profile}
      notifications={notifications}
      title="Avtive AI Assistant"
      subtitle="Ask anything about your Avtive workspace, networking, or follow-ups."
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

      <div className="flex min-h-[420px] flex-col rounded-2xl border border-gray-200 bg-white shadow-2xs">
        {messages.length > 0 ? (
          <div className="flex items-center justify-end border-b border-gray-100 px-4 py-2.5 sm:px-5">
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
          </div>
        ) : null}

        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
          {messages.length === 0 ? (
            <div className="flex h-full min-h-[260px] items-center justify-center">
              <p className="text-sm text-gray-400">
                Start a conversation below.
              </p>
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
            placeholder="Ask anything..."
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
