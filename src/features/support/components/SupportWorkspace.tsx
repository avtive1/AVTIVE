"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Clock,
  HelpCircle,
  Loader2,
  Mail,
  MessageSquare,
  Send,
  ShieldCheck,
} from "lucide-react";
import { DashboardToolShell } from "@/features/dashboard/components/DashboardToolShell";
import type { UserProfileBundle } from "@/features/profile/profile.types";

type SupportWorkspaceProps = {
  profile: UserProfileBundle;
  aiConfigured: boolean;
};

type ChatMsg = {
  role: "user" | "assistant";
  content: string;
};

const QUICK_TOPICS = [
  "How do I share my card with QR or NFC?",
  "How do workspace roles and permissions work?",
  "How do I verify my identity for the Verified Badge?",
  "How do I export my contacts and Smart Notes?",
];

export function SupportWorkspace({
  profile,
  aiConfigured,
}: SupportWorkspaceProps) {
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      role: "assistant",
      content:
        "Hi! I'm Avtive Customer Support. Ask me how to use Avtive features, manage workspaces, verify your profile, or troubleshoot account settings. For privacy, I cannot view your contacts, notes, or workspace records.",
    },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendMessage = async (text: string) => {
    const clean = text.trim();
    if (!clean || sending) return;
    setError(null);
    const nextHistory = [...messages, { role: "user" as const, content: clean }];
    setMessages(nextHistory);
    setInput("");
    setSending(true);
    try {
      const res = await fetch("/api/support/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: clean,
          history: messages.slice(-10),
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        reply?: string;
        error?: string;
      } | null;
      if (!res.ok || !data?.reply) {
        setError(
          data?.error ||
            "Customer support chat is temporarily unavailable. Reach us directly at support@avtive.app."
        );
        return;
      }
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: data.reply! },
      ]);
    } catch {
      setError("Network error contacting Avtive Support.");
    } finally {
      setSending(false);
    }
  };

  return (
    <DashboardToolShell
      profile={profile}
      notifications={profile.notifications ?? []}
      title="Help & Customer Support"
      subtitle="Get product usage help from our isolated support assistant or contact Avtive Customer Care directly."
      badge={aiConfigured ? "Support Chat Ready" : "Email Care Available"}
      activeNav="support"
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Customer Support Chatbot */}
        <section className="flex flex-col rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs sm:p-6 lg:col-span-8">
          <div className="flex items-center justify-between gap-2 border-b border-gray-100 pb-3.5">
            <div className="flex items-center gap-2">
              <MessageSquare className="size-4 text-[#335CFF]" />
              <h3 className="text-sm font-semibold text-gray-900">
                Customer Support Assistant
              </h3>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
              <ShieldCheck className="size-3" />
              <span>Privacy Isolated</span>
            </span>
          </div>

          <div className="my-4 max-h-[380px] flex-1 space-y-3 overflow-y-auto pr-1">
            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                    msg.role === "user"
                      ? "bg-[#335CFF] text-white"
                      : "border border-gray-200 bg-[#F9FAFB] text-gray-800"
                  }`}
                >
                  {msg.content}
                </div>
              </div>
            ))}
            {sending ? (
              <div className="flex items-center gap-2 text-xs text-gray-500">
                <Loader2 className="size-3.5 animate-spin text-[#335CFF]" />
                <span>Support assistant is replying...</span>
              </div>
            ) : null}
          </div>

          <div className="mb-3 flex flex-wrap gap-1.5">
            {QUICK_TOPICS.map((topic) => (
              <button
                key={topic}
                type="button"
                disabled={sending}
                onClick={() => void sendMessage(topic)}
                className="rounded-full border border-gray-200 bg-white px-2.5 py-1 text-[11px] text-gray-600 hover:border-[#335CFF] hover:text-[#335CFF]"
              >
                {topic}
              </button>
            ))}
          </div>

          {error ? (
            <p
              role="alert"
              className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              {error}
            </p>
          ) : null}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about Avtive features, settings, or troubleshooting..."
              className="h-10 min-w-0 flex-1 rounded-lg border border-gray-200 px-3 text-xs text-gray-800 focus:border-[#335CFF] focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-[#335CFF] px-4 text-xs font-semibold text-white hover:bg-[#294EE0] disabled:opacity-50"
            >
              <Send className="size-3.5" />
              <span>Send</span>
            </button>
          </form>
        </section>

        {/* Direct Customer Care Card */}
        <aside className="space-y-4 lg:col-span-4">
          <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs">
            <div className="flex items-center gap-2">
              <HelpCircle className="size-4 text-[#335CFF]" />
              <h3 className="text-sm font-semibold text-gray-900">
                Direct Customer Care
              </h3>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-gray-500">
              Need human assistance with account recovery, identity verification,
              or workspace ownership? Contact our support team directly.
            </p>
            <div className="mt-4 space-y-2.5 text-xs text-gray-700">
              <a
                href="mailto:support@avtive.app"
                className="flex items-center gap-2 rounded-xl border border-gray-100 bg-[#F9FAFB] p-3 font-medium text-[#335CFF] hover:bg-blue-50/40"
              >
                <Mail className="size-4 shrink-0" />
                <span>support@avtive.app</span>
              </a>
              <div className="flex items-center gap-2 rounded-xl border border-gray-100 bg-[#F9FAFB] p-3">
                <Clock className="size-4 shrink-0 text-gray-400" />
                <span>Mon–Fri · 9:00 AM – 6:00 PM UTC</span>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs">
            <h3 className="text-sm font-semibold text-gray-900">
              Quick Self-Service Links
            </h3>
            <ul className="mt-3 space-y-2 text-xs">
              <li>
                <Link href="/account" className="text-[#335CFF] hover:underline">
                  Password &amp; Account Lifecycle Settings
                </Link>
              </li>
              <li>
                <Link
                  href="/settings/notifications"
                  className="text-[#335CFF] hover:underline"
                >
                  Notification Channels &amp; Preferences
                </Link>
              </li>
              <li>
                <Link
                  href="/verification"
                  className="text-[#335CFF] hover:underline"
                >
                  Identity Verification &amp; Verified Badge
                </Link>
              </li>
              <li>
                <Link href="/exports" className="text-[#335CFF] hover:underline">
                  Download Your Workspace Data Export
                </Link>
              </li>
            </ul>
          </div>
        </aside>
      </div>
    </DashboardToolShell>
  );
}
