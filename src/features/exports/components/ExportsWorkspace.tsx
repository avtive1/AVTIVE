"use client";

import { useState } from "react";
import { Download, FileArchive, FileSpreadsheet, FileText, Info, Loader2 } from "lucide-react";
import { DashboardToolShell } from "@/features/dashboard/components/DashboardToolShell";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import type { ExportRequestSummary } from "../exports.queries";

type ExportsWorkspaceProps = {
  profile: UserProfileBundle;
  initialExports: ExportRequestSummary[];
  canExportContacts: boolean;
  canExportNotes: boolean;
  tablesReady: boolean;
};

const MODULE_OPTIONS = [
  {
    id: "contacts",
    label: "Contacts Directory",
    description: "Confirmed Avtive connections and captured business contacts.",
    perm: "contacts" as const,
  },
  {
    id: "connection_history",
    label: "Connection History",
    description: "Timestamps, sources (QR, Link, NFC, Scan), and follow-up status.",
    perm: "contacts" as const,
  },
  {
    id: "smart_notes",
    label: "Smart Notes",
    description: "Structured meeting summaries, key points, and action items.",
    perm: "notes" as const,
  },
  {
    id: "transcripts",
    label: "AI Notetaker Transcripts",
    description: "Text transcripts and consent timestamps (raw audio files excluded by default).",
    perm: "notes" as const,
  },
] as const;

export function ExportsWorkspace({
  profile,
  initialExports,
  canExportContacts,
  canExportNotes,
  tablesReady,
}: ExportsWorkspaceProps) {
  const [exportsList, setExportsList] =
    useState<ExportRequestSummary[]>(initialExports);
  const [selectedModules, setSelectedModules] = useState<string[]>(() => {
    const defaults: string[] = [];
    if (canExportContacts) defaults.push("contacts", "connection_history");
    if (canExportNotes) defaults.push("smart_notes");
    return defaults;
  });
  const [format, setFormat] = useState<"csv" | "pdf" | "zip">("zip");
  const [generating, setGenerating] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
    downloadUrl?: string | null;
  } | null>(null);

  const [syncedExportsState, setSyncedExportsState] = useState({
    wsId: profile.activeWorkspace.id,
    initialExports,
  });
  if (
    syncedExportsState.wsId !== profile.activeWorkspace.id ||
    syncedExportsState.initialExports !== initialExports
  ) {
    setSyncedExportsState({
      wsId: profile.activeWorkspace.id,
      initialExports,
    });
    setExportsList(initialExports);
    setFeedback(null);
  }

  const toggleModule = (id: string) => {
    setSelectedModules((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleGenerate = async () => {
    if (selectedModules.length === 0) return;
    setGenerating(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/exports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          modules: selectedModules,
          format,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        exportRequest?: ExportRequestSummary;
        downloadUrl?: string | null;
      } | null;

      if (!res.ok || !data?.ok || !data.exportRequest) {
        setFeedback({
          type: "error",
          text: data?.error || "Could not generate export.",
        });
        return;
      }

      setExportsList((prev) => [data.exportRequest!, ...prev]);
      setFeedback({
        type: "success",
        text: `Export ready: ${data.exportRequest.fileName}. Expires in 24 hours.`,
        downloadUrl: data.downloadUrl,
      });
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while generating export.",
      });
    } finally {
      setGenerating(false);
    }
  };

  return (
    <DashboardToolShell
      profile={profile}
      notifications={profile.notifications ?? []}
      title="Data Export"
      subtitle={`Export structured data strictly from ${profile.workspaceName} in CSV, PDF, or ZIP archive format.`}
      badge="Private Expiring Downloads"
      activeNav="exports"
    >
      {!tablesReady ? (
        <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          Data Export requires applying the latest V1 database migration.
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="space-y-5 rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs sm:p-6 lg:col-span-7">
          <div>
            <h3 className="text-base font-semibold text-gray-900">
              Select Modules to Export
            </h3>
            <p className="mt-0.5 text-xs text-gray-500">
              Exports are strictly isolated to your active workspace and honor
              your role permissions.
            </p>
          </div>

          <div className="space-y-2.5">
            {MODULE_OPTIONS.map((mod) => {
              const allowed =
                mod.perm === "contacts" ? canExportContacts : canExportNotes;
              const checked = selectedModules.includes(mod.id);
              return (
                <label
                  key={mod.id}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-xs transition-colors ${
                    !allowed
                      ? "cursor-not-allowed border-gray-100 bg-gray-50 opacity-55"
                      : checked
                        ? "border-[#335CFF] bg-blue-50/40"
                        : "border-gray-200 bg-white hover:bg-gray-50"
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={!allowed}
                    checked={checked}
                    onChange={() => toggleModule(mod.id)}
                    className="mt-0.5 size-4 rounded border-gray-300 text-[#335CFF]"
                  />
                  <div>
                    <p className="font-semibold text-gray-900">{mod.label}</p>
                    <p className="mt-0.5 text-[11px] text-gray-500">
                      {allowed
                        ? mod.description
                        : "Your role in this workspace does not include export permission for this module."}
                    </p>
                  </div>
                </label>
              );
            })}
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold text-gray-800">
              Export Format
            </p>
            <div className="grid grid-cols-3 gap-2.5">
              {(
                [
                  { id: "csv", label: "CSV", desc: "Spreadsheet", Icon: FileSpreadsheet },
                  { id: "pdf", label: "PDF", desc: "Readable Report", Icon: FileText },
                  { id: "zip", label: "ZIP", desc: "Full Bundle", Icon: FileArchive },
                ] as const
              ).map(({ id, label, desc, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFormat(id)}
                  className={`flex flex-col items-center rounded-xl border p-3 text-center transition-all ${
                    format === id
                      ? "border-[#335CFF] bg-blue-50/50 text-[#335CFF] ring-2 ring-[#335CFF]/20"
                      : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
                  }`}
                >
                  <Icon className="size-5" />
                  <span className="mt-1.5 text-xs font-semibold">{label}</span>
                  <span className="text-[10px] text-gray-500">{desc}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50/70 p-3 text-[11px] text-blue-950">
            <Info className="mt-0.5 size-3.5 shrink-0 text-[#335CFF]" />
            <span>
              Raw audio recordings from AI Notetaker are excluded from exports
              by default to protect privacy and keep downloads compact.
            </span>
          </div>

          {feedback ? (
            <div
              role="status"
              className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                feedback.type === "success"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-red-200 bg-red-50 text-red-700"
              }`}
            >
              <span>{feedback.text}</span>
              {feedback.downloadUrl ? (
                <a
                  href={feedback.downloadUrl}
                  className="inline-flex h-7 items-center gap-1 rounded-md bg-emerald-700 px-2.5 text-[11px] font-semibold text-white hover:bg-emerald-800"
                >
                  <Download className="size-3" />
                  <span>Download Now</span>
                </a>
              ) : null}
            </div>
          ) : null}

          <button
            type="button"
            disabled={generating || selectedModules.length === 0}
            onClick={() => void handleGenerate()}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#335CFF] text-xs font-semibold text-white hover:bg-[#294EE0] disabled:opacity-50"
          >
            {generating ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                <span>Generating Secure Export...</span>
              </>
            ) : (
              <>
                <Download className="size-4" />
                <span>Generate {format.toUpperCase()} Export</span>
              </>
            )}
          </button>
        </section>

        <aside className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs sm:p-6 lg:col-span-5">
          <h3 className="text-sm font-semibold text-gray-900">
            Recent Exports ({exportsList.length})
          </h3>
          {exportsList.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-gray-200 bg-[#F9FAFB] p-8 text-center text-xs text-gray-500">
              No exports generated for this workspace yet.
            </p>
          ) : (
            <div className="mt-4 space-y-2.5">
              {exportsList.map((exp) => {
                const expired = Boolean(exp.isExpired);
                return (
                  <div
                    key={exp.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-gray-100 bg-[#F9FAFB] p-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-gray-900">
                        {exp.fileName}
                      </p>
                      <p className="mt-0.5 text-[11px] text-gray-500">
                        {exp.format.toUpperCase()} ·{" "}
                        {Math.max(1, Math.round(exp.fileSizeBytes / 1024))} KB ·{" "}
                        {new Date(exp.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    {expired ? (
                      <span className="shrink-0 rounded bg-gray-200 px-2 py-1 text-[10px] font-medium text-gray-600">
                        Expired
                      </span>
                    ) : (
                      <a
                        href={`/api/exports/${encodeURIComponent(exp.id)}/download`}
                        className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 text-[11px] font-medium text-gray-700 hover:bg-gray-50"
                      >
                        <Download className="size-3" />
                        <span>Download</span>
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </aside>
      </div>
    </DashboardToolShell>
  );
}
