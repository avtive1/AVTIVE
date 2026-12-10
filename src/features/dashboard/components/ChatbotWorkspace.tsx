"use client";

import { useState } from "react";
import { Bot, Info, Loader2, Send, User } from "lucide-react";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import type { AiChatMessage, AiProviderStatus } from "@/lib/providers/ai";
import type { NotificationRecord } from "../integrations.types";
import { DashboardToolShell } from "./DashboardToolShell";

type ChatbotWorkspaceProps = {
  profile: UserProfileBundle;
  aiStatus: AiProviderStatus;
  notifications: NotificationRecord[];
};

const QUICK_PROMPTS = [
  "How do I customize and download my QR code?",
  "Summarize my current connections and profile completion.",
  "How does offline Lead Capture sync work?",
  "How do I set a pending connection reminder?",
];

/**
 * Feature 4: Avtive AI Assistant — Grounded in Avtive Individual User capabilities
 * and the authenticated user's own authorized summary. Never fabricates replies or actions.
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

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    setError(null);
    const nextHistory = [...messages, { role: "user" as const, content: trimmed }];
    setMessages(nextHistory);
    setInput("");
    setLoading(true);

    try {
      const response = await fetch("/api/dashboard/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          history: messages.slice(-8),
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        reply?: string;
        error?: string;
      } | null;

      if (!response.ok || !payload?.reply) {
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
      setError("Network error while contacting the Avtive assistant.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <DashboardToolShell
      profile={profile}
      notifications={notifications}
      title="Avtive AI Assistant"
      subtitle="Ask questions about Avtive features, navigation, or your own authorized profile and connection summary."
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

      <div className="flex min-h-[520px] flex-col rounded-2xl border border-gray-200 bg-white shadow-2xs">
        <div className="flex-1 space-y-4 overflow-y-auto p-5 sm:p-6">
          {messages.length === 0 ? (
            <div className="mx-auto max-w-lg py-8 text-center">
              <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                <Bot className="size-6" />
              </div>
              <h3 className="text-base font-semibold text-gray-900">
                Hi {profile.firstName}, how can I help with Avtive?
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-gray-500">
                I can guide you through digital card themes, QR/NFC sharing,
                Lead Capture, and your own connection summary. I cannot access
                any other user&apos;s data.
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

                <div
                  className={`max-w-[80%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                    msg.role === "user"
                      ? "bg-[#335CFF] text-white"
                      : "border border-gray-100 bg-[#F9FAFB] text-gray-800"
                  }`}
                >
                  {msg.content}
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
            maxLength={2000}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about Avtive features or your connections..."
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
