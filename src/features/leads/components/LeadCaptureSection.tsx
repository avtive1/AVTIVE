"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
    AlertCircle,
    ArrowDown,
    ArrowUp,
    Contact,
    FileText,
    Globe,
    GripVertical,
    Mail,
    Phone,
    Plus,
    RefreshCw,
    User,
    X,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import { useActionFeedback } from "@/hooks/useActionFeedback";
import { saveLeadCaptureConfigAction } from "../leads.actions";
import {
    flushOfflineLeadQueue,
    hydrateOfflineLeadQueueFromIdb,
    readOfflineLeadQueue,
    subscribeOfflineLeadQueue,
} from "../offline-queue";
import {
    getRequiredLeadFieldsForFollowUp,
    type FollowUpConfig,
    type LeadCaptureConfig,
    type LeadCaptureField,
    type LeadCaptureFieldType,
} from "../leads.types";
import { LeadsWorkspaceShell } from "./LeadsWorkspaceShell";

type LeadCaptureSectionProps = {
    profile: UserProfileBundle;
    initialConfig: LeadCaptureConfig;
    followUp?: FollowUpConfig;
    tablesReady: boolean;
};

function createSlugKey(label: string, existingKeys: Set<string>): string {
    const base =
        label
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "_")
            .replace(/^_+|_+$/g, "") || "custom_field";
    let candidate = base.slice(0, 40);
    let suffix = 2;
    while (existingKeys.has(candidate)) {
        candidate = `${base.slice(0, 35)}_${suffix}`;
        suffix += 1;
    }
    return candidate;
}

/**
 * Lead Capture form builder & live visitor preview matching Avtive.pdf Pages 30, 44, 48.
 */
export function LeadCaptureSection({
    profile,
    initialConfig,
    followUp,
    tablesReady,
}: LeadCaptureSectionProps) {
    const [saved, setSaved] = useState(initialConfig);
    const [enabled, setEnabled] = useState(initialConfig.enabled);
    const [headerText, setHeaderText] = useState(initialConfig.headerText);
    const [disclaimerText, setDisclaimerText] = useState(
        initialConfig.disclaimerText
    );
    const [buttonText, setButtonText] = useState(initialConfig.buttonText);
    const [fields, setFields] = useState<LeadCaptureField[]>(initialConfig.fields);

    const [addingField, setAddingField] = useState(false);
    const [newFieldLabel, setNewFieldLabel] = useState("");
    const [newFieldType, setNewFieldType] = useState<LeadCaptureFieldType>("text");
    const [newFieldRequired, setNewFieldRequired] = useState(false);
    const [isOnlineOverride, setIsOnlineOverride] = useState<boolean | null>(null);
    const isOnline = useSyncExternalStore(
        (cb) => {
            if (typeof window === "undefined") return () => {};
            window.addEventListener("online", cb);
            window.addEventListener("offline", cb);
            return () => {
                window.removeEventListener("online", cb);
                window.removeEventListener("offline", cb);
            };
        },
        () => isOnlineOverride ?? navigator.onLine,
        () => true
    );
    const [syncingQueue, setSyncingQueue] = useState(false);
    const [syncStatusLabel, setSyncStatusLabel] = useState<string | null>(null);
    const cardSlug = profile.card.usernameSlug;
    const queuedItems = useSyncExternalStore(
        subscribeOfflineLeadQueue,
        () => readOfflineLeadQueue(cardSlug || undefined),
        () => []
    );
    const pendingCount = queuedItems.length;
    const hasFailedSync = queuedItems.some((item) => item.syncStatus === "sync_failed");

    useEffect(() => {
        if (typeof window === "undefined") return;
        void hydrateOfflineLeadQueueFromIdb();
        const onOnline = () => {
            setIsOnlineOverride(true);
            void (async () => {
                if (readOfflineLeadQueue(cardSlug || undefined).length === 0) return;
                setSyncingQueue(true);
                try {
                    const res = await flushOfflineLeadQueue(cardSlug || undefined);
                    if (res.syncedIds.length > 0 || res.duplicateIds.length > 0) {
                        setSyncStatusLabel("Synced");
                    }
                } finally {
                    setSyncingQueue(false);
                }
            })();
        };
        const onOffline = () => setIsOnlineOverride(false);
        window.addEventListener("online", onOnline);
        window.addEventListener("offline", onOffline);
        return () => {
            window.removeEventListener("online", onOnline);
            window.removeEventListener("offline", onOffline);
        };
    }, [cardSlug]);

    const handleSyncPending = async () => {
        setSyncingQueue(true);
        setSyncStatusLabel(null);
        try {
            const res = await flushOfflineLeadQueue(cardSlug || undefined);
            if (res.syncedIds.length > 0 || res.duplicateIds.length > 0) {
                setSyncStatusLabel("Synced");
            } else if (res.failedIds.length > 0) {
                setSyncStatusLabel("Sync Failed");
            }
        } finally {
            setSyncingQueue(false);
        }
    };

    const [feedback, setFeedback] = useState<{
        type: "success" | "error";
        text: string;
    } | null>(null);
    const formSignature = useMemo(
        () =>
            JSON.stringify({
                enabled,
                headerText,
                disclaimerText,
                buttonText,
                fields,
            }),
        [enabled, headerText, disclaimerText, buttonText, fields]
    );
    const saveFeedback = useActionFeedback(formSignature);
    const isPending = saveFeedback.isPending;

    const [prevInitialConfig, setPrevInitialConfig] = useState(initialConfig);
    if (prevInitialConfig !== initialConfig) {
        setPrevInitialConfig(initialConfig);
        setSaved(initialConfig);
        setEnabled(initialConfig.enabled);
        setHeaderText(initialConfig.headerText);
        setDisclaimerText(initialConfig.disclaimerText);
        setButtonText(initialConfig.buttonText);
        setFields(initialConfig.fields);
    }

    const toggleFieldEnabled = (id: string) => {
        setFields((prev) =>
            prev.map((field) =>
                field.id === id && field.key !== "full_name"
                    ? { ...field, enabled: !field.enabled }
                    : field
            )
        );
    };

    const toggleFieldRequired = (id: string) => {
        setFields((prev) =>
            prev.map((field) =>
                field.id === id && field.key !== "full_name"
                    ? { ...field, required: !field.required }
                    : field
            )
        );
    };

    const removeField = (id: string) => {
        setFields((prev) => {
            if (prev.length <= 1) return prev;
            return prev
                .filter((field) => field.id !== id)
                .map((field, index) => ({ ...field, order: index }));
        });
    };

    const moveField = (index: number, direction: -1 | 1) => {
        setFields((prev) => {
            const target = index + direction;
            if (target < 0 || target >= prev.length) return prev;
            const copy = [...prev];
            const [moved] = copy.splice(index, 1);
            copy.splice(target, 0, moved);
            return copy.map((field, idx) => ({ ...field, order: idx }));
        });
    };

    const handleAddFieldConfirm = () => {
        const label = newFieldLabel.trim();
        if (!label) return;
        if (fields.length >= 12) {
            setFeedback({
                type: "error",
                text: "You can configure up to 12 lead capture fields.",
            });
            return;
        }

        const existingKeys = new Set(fields.map((f) => f.key));
        const key = createSlugKey(label, existingKeys);
        const nextField: LeadCaptureField = {
            id: key,
            key,
            label: label.slice(0, 60),
            type: newFieldType,
            placeholder:
                newFieldType === "email"
                    ? "name@example.com"
                    : newFieldType === "phone"
                        ? "(555) 000-0000"
                        : newFieldType === "url"
                            ? "https://example.com"
                            : `Enter ${label.toLowerCase()}`,
            enabled: true,
            required: newFieldRequired,
            order: fields.length,
        };

        setFields((prev) => [...prev, nextField]);
        setNewFieldLabel("");
        setNewFieldType("text");
        setNewFieldRequired(false);
        setAddingField(false);
    };

    const handleDiscard = () => {
        saveFeedback.reset();
        setEnabled(saved.enabled);
        setHeaderText(saved.headerText);
        setDisclaimerText(saved.disclaimerText);
        setButtonText(saved.buttonText);
        setFields(saved.fields);
        setAddingField(false);
        setFeedback(null);
    };

    const handleSave = async () => {
        if (isPending) return;
        setFeedback(null);
        saveFeedback.start();
        try {
            const nextFields = fields.map((f, index) => ({ ...f, order: index }));
            const result = await saveLeadCaptureConfigAction({
                enabled,
                headerText: headerText.trim(),
                disclaimerText: disclaimerText.trim(),
                buttonText: buttonText.trim(),
                fields: nextFields,
            });

            if (result.ok) {
                const nextSaved: LeadCaptureConfig = {
                    enabled,
                    headerText: headerText.trim(),
                    disclaimerText: disclaimerText.trim(),
                    buttonText: buttonText.trim(),
                    fields: nextFields,
                };
                setSaved(nextSaved);
                saveFeedback.succeed(
                    JSON.stringify({
                        enabled: nextSaved.enabled,
                        headerText: nextSaved.headerText,
                        disclaimerText: nextSaved.disclaimerText,
                        buttonText: nextSaved.buttonText,
                        fields: nextSaved.fields,
                    })
                );
                setFeedback({ type: "success", text: result.message });
            } else {
                saveFeedback.fail();
                setFeedback({ type: "error", text: result.message });
            }
        } catch {
            saveFeedback.fail();
            setFeedback({
                type: "error",
                text: "Could not save lead capture settings. Please try again.",
            });
        }
    };

    const enabledFields = fields.filter((field) => field.enabled);

    // Channel-dependent required fields from active workspace Follow-Up configuration
    const channelRequirements = followUp
        ? getRequiredLeadFieldsForFollowUp(followUp)
        : [];
    const missingChannelFields = channelRequirements.filter((req) => {
        const match = fields.find(
            (field) =>
                field.key === req.key ||
                (req.type === "email" && field.type === "email") ||
                (req.type === "phone" && field.type === "phone")
        );
        return !match || !match.enabled || !match.required;
    });

    const handleSyncChannelRequirements = () => {
        setFields((prev) => {
            const next = [...prev];
            for (const req of channelRequirements) {
                const idx = next.findIndex(
                    (field) =>
                        field.key === req.key ||
                        (req.type === "email" && field.type === "email") ||
                        (req.type === "phone" && field.type === "phone")
                );
                if (idx >= 0) {
                    next[idx] = { ...next[idx], enabled: true, required: true };
                } else if (next.length < 12) {
                    next.push({
                        id: req.key,
                        key: req.key,
                        label: req.label,
                        type: req.type,
                        placeholder:
                            req.type === "email"
                                ? "name@example.com"
                                : req.type === "phone"
                                    ? "(555) 000-0000"
                                    : "https://linkedin.com/in/username",
                        enabled: true,
                        required: true,
                        order: next.length,
                    });
                }
            }
            return next.map((item, idx) => ({ ...item, order: idx }));
        });
        setFeedback({
            type: "success",
            text: "Enabled and required the fields needed for your active follow-up channels. Click Update to save.",
        });
    };

    const previewSlot = (
        <div
            data-testid="lead-capture-live-preview"
            className="rounded-[24px] border border-gray-200 bg-white p-6 shadow-xs"
        >
            <div className="flex flex-col items-center border-b border-gray-100 pb-5 text-center">
                <div className="mb-3 flex size-12 items-center justify-center rounded-full border border-gray-100 bg-[#F9FAFB] shadow-2xs">
                    <Contact className="size-5 text-gray-800" />
                </div>
                <h2 className="text-lg font-semibold tracking-tight text-gray-900">
                    {headerText.trim() || `Share your info with ${profile.card.name}`}
                </h2>
                {!enabled ? (
                    <Badge variant="default" size="sm" className="mt-2">
                        Lead Capture currently off
                    </Badge>
                ) : null}
            </div>

            <div className="mt-5 space-y-3.5">
                {enabledFields.map((field) => {
                    const Icon =
                        field.type === "email"
                            ? Mail
                            : field.type === "phone"
                                ? Phone
                                : field.type === "url"
                                    ? Globe
                                    : field.type === "textarea"
                                        ? FileText
                                        : User;

                    return (
                        <div key={field.id} className="space-y-1">
                            <p className="text-xs font-medium text-gray-700">
                                {field.label}
                                {field.required ? (
                                    <span className="ml-0.5 text-[#335CFF]">*</span>
                                ) : null}
                            </p>
                            <div className="flex h-10 items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 text-xs text-gray-400">
                                <Icon className="size-3.5 shrink-0 text-gray-400" />
                                <span className="truncate">
                                    {field.placeholder || `Enter ${field.label.toLowerCase()}`}
                                </span>
                            </div>
                        </div>
                    );
                })}

                <div className="pt-2">
                    <div className="flex h-11 w-full items-center justify-center rounded-xl bg-[#335CFF] text-sm font-semibold text-white shadow-xs">
                        {buttonText.trim() || "Connect"}
                    </div>
                    <p className="mt-3 text-center text-[11px] text-gray-500">
                        {disclaimerText.trim() || "Avtive does not share or sell your data"}
                    </p>
                </div>
            </div>
        </div>
    );

    return (
        <LeadsWorkspaceShell
            activeSection="capture"
            profile={profile}
            tablesReady={tablesReady}
            previewSlot={previewSlot}
        >
            <div className="space-y-5">
                <div className="flex items-start gap-3 border-b border-gray-100 pb-4">
                    <Switch
                        checked={enabled}
                        onCheckedChange={setEnabled}
                        aria-label="Enable Lead Capture"
                        className="mt-0.5"
                    />
                    <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h1 className="text-sm font-semibold text-gray-900">Lead Capture</h1>
                            <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                        isOnline
                                            ? "bg-emerald-50 text-emerald-700"
                                            : "bg-amber-100 text-amber-800"
                                    }`}
                                >
                                    <span
                                        className={`size-1.5 rounded-full ${
                                            isOnline ? "bg-emerald-500" : "bg-amber-500"
                                        }`}
                                    />
                                    <span>{isOnline ? "Online" : "Offline"}</span>
                                </span>
                                {pendingCount > 0 ? (
                                    <button
                                        type="button"
                                        disabled={syncingQueue}
                                        onClick={() => void handleSyncPending()}
                                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                                            hasFailedSync
                                                ? "border-red-200 bg-red-50 text-red-700"
                                                : "border-amber-200 bg-amber-50 text-amber-800"
                                        }`}
                                    >
                                        <RefreshCw className={`size-2.5 ${syncingQueue ? "animate-spin" : ""}`} />
                                        <span>
                                            {pendingCount} {hasFailedSync ? "Sync Failed" : "Pending Sync"}
                                        </span>
                                    </button>
                                ) : syncStatusLabel ? (
                                    <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                                        {syncStatusLabel}
                                    </span>
                                ) : null}
                            </div>
                        </div>
                        <p className="mt-0.5 text-xs leading-relaxed text-gray-500">
                            When Lead Capture Mode is on, your form pops up instantly when
                            your profile is shared.
                        </p>
                    </div>
                </div>

                {missingChannelFields.length > 0 ? (
                    <div className="rounded-xl border border-amber-200 bg-amber-50/90 p-3.5 text-xs text-amber-900">
                        <div className="flex items-start gap-2">
                            <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-600" />
                            <div className="space-y-1.5">
                                <p className="font-semibold">
                                    Active follow-up channels need required capture fields
                                </p>
                                <ul className="list-disc space-y-0.5 pl-4 text-amber-800">
                                    {missingChannelFields.map((req) => (
                                        <li key={req.key}>
                                            <strong>{req.label}</strong>: {req.reason}
                                        </li>
                                    ))}
                                </ul>
                                <button
                                    type="button"
                                    onClick={handleSyncChannelRequirements}
                                    className="mt-1 inline-flex h-7 items-center rounded-md border border-amber-300 bg-white px-2.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                                >
                                    Enable &amp; Require Missing Fields
                                </button>
                            </div>
                        </div>
                    </div>
                ) : null}

                <div className="space-y-1.5">
                    <label
                        htmlFor="capture-header"
                        className="text-xs font-medium text-gray-700"
                    >
                        Form Header <span className="text-[#335CFF]">*</span>
                    </label>
                    <input
                        id="capture-header"
                        type="text"
                        maxLength={120}
                        value={headerText}
                        onChange={(event) => setHeaderText(event.target.value)}
                        placeholder={`Share your info back with ${profile.firstName}`}
                        className="h-11 w-full rounded-xl border border-gray-200 bg-white px-3.5 text-sm text-gray-800 focus:border-[#335CFF] focus:ring-3 focus:ring-[#335CFF]/20 focus:outline-none"
                    />
                </div>

                <div className="space-y-1.5">
                    <label
                        htmlFor="capture-disclaimer"
                        className="text-xs font-medium text-gray-700"
                    >
                        Disclaimer <span className="text-[#335CFF]">*</span>
                    </label>
                    <input
                        id="capture-disclaimer"
                        type="text"
                        maxLength={240}
                        value={disclaimerText}
                        onChange={(event) => setDisclaimerText(event.target.value)}
                        placeholder="Avtive does not share or sell your data"
                        className="h-11 w-full rounded-xl border border-gray-200 bg-white px-3.5 text-sm text-gray-800 focus:border-[#335CFF] focus:ring-3 focus:ring-[#335CFF]/20 focus:outline-none"
                    />
                </div>

                <div className="space-y-1.5">
                    <label
                        htmlFor="capture-button-text"
                        className="text-xs font-medium text-gray-700"
                    >
                        Contact Button Text <span className="text-[#335CFF]">*</span>
                    </label>
                    <input
                        id="capture-button-text"
                        type="text"
                        maxLength={40}
                        value={buttonText}
                        onChange={(event) => setButtonText(event.target.value)}
                        placeholder="Connect"
                        className="h-11 w-full rounded-xl border border-gray-200 bg-white px-3.5 text-sm text-gray-800 focus:border-[#335CFF] focus:ring-3 focus:ring-[#335CFF]/20 focus:outline-none"
                    />
                </div>

                <div className="space-y-2.5">
                    <p className="text-xs font-medium text-gray-700">
                        Input Fields <span className="text-[#335CFF]">*</span>
                    </p>

                    <div className="space-y-2">
                        {fields.map((field, index) => (
                            <div
                                key={field.id}
                                className="flex items-center justify-between gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2.5"
                            >
                                <div className="flex min-w-0 items-center gap-2">
                                    <GripVertical className="size-4 shrink-0 text-gray-400" />
                                    <div className="min-w-0">
                                        <p className="truncate text-sm font-medium text-gray-800">
                                            {field.label}
                                        </p>
                                        <div className="mt-0.5 flex items-center gap-1.5">
                                            <span className="text-[10px] text-gray-400 uppercase">
                                                {field.type}
                                            </span>
                                            <button
                                                type="button"
                                                disabled={field.key === "full_name"}
                                                onClick={() => toggleFieldRequired(field.id)}
                                                className={`rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors ${field.required
                                                    ? "bg-blue-50 text-[#335CFF]"
                                                    : "bg-gray-100 text-gray-500 hover:bg-gray-200"
                                                    } disabled:cursor-default`}
                                            >
                                                {field.required ? "Required" : "Optional"}
                                            </button>
                                        </div>
                                    </div>
                                </div>

                                <div className="flex shrink-0 items-center gap-1.5">
                                    <button
                                        type="button"
                                        aria-label={`Move ${field.label} up`}
                                        disabled={index === 0}
                                        onClick={() => moveField(index, -1)}
                                        className="inline-flex size-6 items-center justify-center rounded text-gray-400 hover:bg-gray-100 hover:text-gray-700 disabled:opacity-30"
                                    >
                                        <ArrowUp className="size-3.5" />
                                    </button>
                                    <button
                                        type="button"
                                        aria-label={`Move ${field.label} down`}
                                        disabled={index === fields.length - 1}
                                        onClick={() => moveField(index, 1)}
                                        className="inline-flex size-6 items-center justify-center rounded text-gray-400 hover:bg-gray-100 hover:text-gray-700 disabled:opacity-30"
                                    >
                                        <ArrowDown className="size-3.5" />
                                    </button>

                                    <button
                                        type="button"
                                        role="switch"
                                        aria-checked={field.enabled}
                                        aria-label={`Toggle ${field.label}`}
                                        disabled={field.key === "full_name"}
                                        onClick={() => toggleFieldEnabled(field.id)}
                                        className={`inline-flex h-5 w-9 items-center rounded-full p-0.5 transition-colors disabled:cursor-not-allowed disabled:opacity-70 ${field.enabled ? "bg-[#335CFF]" : "bg-gray-200"
                                            }`}
                                    >
                                        <span
                                            className={`size-4 rounded-full bg-white shadow-xs transition-transform ${field.enabled ? "translate-x-4" : "translate-x-0"
                                                }`}
                                        />
                                    </button>

                                    {field.key !== "full_name" ? (
                                        <button
                                            type="button"
                                            aria-label={`Remove ${field.label}`}
                                            onClick={() => removeField(field.id)}
                                            className="inline-flex size-6 items-center justify-center rounded text-gray-400 hover:bg-red-50 hover:text-red-600"
                                        >
                                            <X className="size-3.5" />
                                        </button>
                                    ) : (
                                        <span className="size-6" aria-hidden="true" />
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>

                    {addingField ? (
                        <div className="space-y-3 rounded-xl border border-gray-200 bg-white p-4 shadow-md">
                            <input
                                type="text"
                                value={newFieldLabel}
                                maxLength={60}
                                onChange={(event) => setNewFieldLabel(event.target.value)}
                                placeholder="Field label (e.g. Company, Job Title, Notes)..."
                                className="h-11 w-full rounded-xl border border-gray-200 bg-white px-3.5 text-sm text-gray-800 focus:border-[#335CFF] focus:ring-3 focus:ring-[#335CFF]/20 focus:outline-none"
                            />
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <select
                                    aria-label="New field type"
                                    value={newFieldType}
                                    onChange={(event) =>
                                        setNewFieldType(event.target.value as LeadCaptureFieldType)
                                    }
                                    className="h-9 rounded-lg border border-gray-200 bg-white px-2.5 text-xs text-gray-700 focus:border-[#335CFF] focus:outline-none"
                                >
                                    <option value="text">Text</option>
                                    <option value="email">Email</option>
                                    <option value="phone">Phone</option>
                                    <option value="url">Website URL</option>
                                    <option value="textarea">Notes</option>
                                </select>
                                <label className="inline-flex items-center gap-1.5 text-xs text-gray-600">
                                    <input
                                        type="checkbox"
                                        checked={newFieldRequired}
                                        onChange={(event) =>
                                            setNewFieldRequired(event.target.checked)
                                        }
                                        className="size-3.5 rounded border-gray-300 text-[#335CFF]"
                                    />
                                    <span>Required field</span>
                                </label>
                            </div>
                            <div className="grid grid-cols-2 gap-2.5">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setAddingField(false);
                                        setNewFieldLabel("");
                                    }}
                                    className="h-9 rounded-lg border border-gray-200 bg-white text-xs font-medium text-gray-700 hover:bg-gray-50"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    onClick={handleAddFieldConfirm}
                                    disabled={!newFieldLabel.trim()}
                                    className="h-9 rounded-lg bg-[#335CFF] text-xs font-medium text-white hover:bg-[#294EE0] disabled:opacity-50"
                                >
                                    Done
                                </button>
                            </div>
                        </div>
                    ) : null}

                    <button
                        type="button"
                        onClick={() => setAddingField(true)}
                        className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[#EEF2FF] text-xs font-semibold text-[#335CFF] transition-colors hover:bg-[#E0E7FF]"
                    >
                        <Plus className="size-3.5" />
                        <span>Add Field</span>
                    </button>
                </div>

                {feedback ? (
                    <Alert variant={feedback.type === "success" ? "success" : "error"}>
                        {feedback.text}
                    </Alert>
                ) : null}

                <div className="grid grid-cols-2 gap-3 pt-1">
                    <button
                        type="button"
                        onClick={handleDiscard}
                        disabled={isPending}
                        className="inline-flex h-11 items-center justify-center rounded-xl border border-gray-200 bg-white text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-60"
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={() => void handleSave()}
                        disabled={isPending}
                        className="inline-flex h-11 items-center justify-center rounded-xl bg-[#335CFF] text-sm font-semibold text-white transition-colors hover:bg-[#294EE0] disabled:opacity-60"
                    >
                        {saveFeedback.getLabel({
                            idle: "Update",
                            pending: "Updating...",
                            saved: "Updated ✓",
                            error: "Try Again",
                        })}
                    </button>
                </div>
            </div>
        </LeadsWorkspaceShell>
    );
}
