"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  BellRing,
  Building2,
  CheckCircle2,
  Download,
  Edit3,
  FileText,
  Globe,
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  Tag,
  Trash2,
  Unlink,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { DashboardToolShell } from "@/features/dashboard/components/DashboardToolShell";
import { CONNECTION_SOURCE_LABELS } from "@/features/leads/leads.types";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import {
  createContactTagAction,
  deleteContactAction,
  disconnectContactAction,
  saveContactAction,
  toggleContactTagAction,
} from "../contacts.actions";
import {
  CONTACT_CATEGORIES,
  TAG_COLORS,
  type ContactRecord,
  type ContactRelationshipType,
  type ContactTag,
} from "../contacts.types";

type ContactsWorkspaceProps = {
  profile: UserProfileBundle;
  initialContacts: ContactRecord[];
  initialTags: ContactTag[];
  tablesReady: boolean;
  permissions: {
    canView: boolean;
    canCreate: boolean;
    canEdit: boolean;
    canDelete: boolean;
    canExport: boolean;
  };
};

type ContactFormState = {
  id?: string;
  fullName: string;
  title: string;
  company: string;
  email: string;
  phone: string;
  website: string;
  handle: string;
  location: string;
  category: string;
  notes: string;
  relationshipType: ContactRelationshipType;
};

const EMPTY_FORM: ContactFormState = {
  fullName: "",
  title: "",
  company: "",
  email: "",
  phone: "",
  website: "",
  handle: "",
  location: "",
  category: "",
  notes: "",
  relationshipType: "captured_contact",
};

export function ContactsWorkspace({
  profile,
  initialContacts,
  initialTags,
  tablesReady,
  permissions,
}: ContactsWorkspaceProps) {
  const [contacts, setContacts] = useState<ContactRecord[]>(initialContacts);
  const [tags, setTags] = useState<ContactTag[]>(initialTags);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [tagFilter, setTagFilter] = useState<string>("all");
  const [relationshipFilter, setRelationshipFilter] = useState<string>("all");
  const [showDisconnected, setShowDisconnected] = useState(false);

  const [selectedId, setSelectedId] = useState<string | null>(
    initialContacts[0]?.id ?? null
  );
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<ContactFormState>(EMPTY_FORM);

  const [newTagName, setNewTagName] = useState("");
  const [newTagColor, setNewTagColor] = useState<string>(TAG_COLORS[0]);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const [syncedInputs, setSyncedInputs] = useState({
    wsId: profile.activeWorkspace.id,
    initialContacts,
    initialTags,
  });
  if (
    syncedInputs.wsId !== profile.activeWorkspace.id ||
    syncedInputs.initialContacts !== initialContacts ||
    syncedInputs.initialTags !== initialTags
  ) {
    setSyncedInputs({
      wsId: profile.activeWorkspace.id,
      initialContacts,
      initialTags,
    });
    setContacts(initialContacts);
    setTags(initialTags);
    setSelectedId(initialContacts[0]?.id ?? null);
    setFeedback(null);
  }

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts.filter((c) => {
      if (!showDisconnected && c.isDisconnected) return false;
      if (categoryFilter !== "all" && (c.category || "") !== categoryFilter) {
        return false;
      }
      if (
        relationshipFilter !== "all" &&
        c.relationshipType !== relationshipFilter
      ) {
        return false;
      }
      if (tagFilter !== "all" && !c.tags.some((t) => t.id === tagFilter)) {
        return false;
      }
      if (q) {
        const haystack = [
          c.fullName,
          c.email,
          c.phone,
          c.company,
          c.title,
          c.location,
          c.category,
          c.notes,
          ...c.tags.map((t) => t.name),
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    contacts,
    search,
    categoryFilter,
    tagFilter,
    relationshipFilter,
    showDisconnected,
  ]);

  const selectedContact =
    filteredContacts.find((c) => c.id === selectedId) ??
    filteredContacts[0] ??
    null;

  const openCreateForm = () => {
    setForm(EMPTY_FORM);
    setFormOpen(true);
    setFeedback(null);
  };

  const openEditForm = (c: ContactRecord) => {
    setForm({
      id: c.id,
      fullName: c.fullName,
      title: c.title,
      company: c.company,
      email: c.email,
      phone: c.phone,
      website: c.website,
      handle: c.handle,
      location: c.location,
      category: c.category,
      notes: c.notes,
      relationshipType: c.relationshipType,
    });
    setFormOpen(true);
    setFeedback(null);
  };

  const handleSaveContact = () => {
    setFeedback(null);
    startTransition(async () => {
      const result = await saveContactAction({
        ...form,
        source: "manual",
      });
      if (!result.ok) {
        setFeedback({ type: "error", text: result.message });
        return;
      }
      const now = new Date().toISOString();
      if (form.id) {
        setContacts((prev) =>
          prev.map((c) =>
            c.id === form.id
              ? {
                  ...c,
                  fullName: form.fullName,
                  title: form.title,
                  company: form.company,
                  email: form.email,
                  phone: form.phone,
                  website: form.website,
                  handle: form.handle,
                  location: form.location,
                  category: form.category,
                  notes: form.notes,
                  relationshipType: form.relationshipType,
                  updatedAt: now,
                }
              : c
          )
        );
      } else if (result.data?.id) {
        const created: ContactRecord = {
          id: result.data.id,
          workspaceId: profile.activeWorkspace.isPersonal
            ? null
            : profile.activeWorkspace.id,
          connectionId: null,
          matchedUserId: null,
          relationshipType: form.relationshipType,
          fullName: form.fullName,
          title: form.title,
          company: form.company,
          email: form.email,
          phone: form.phone,
          website: form.website,
          handle: form.handle,
          location: form.location,
          category: form.category,
          notes: form.notes,
          source: "manual",
          isDisconnected: false,
          disconnectedAt: null,
          tags: [],
          followUpStatus: "none",
          connectionStatus: null,
          linkedNotes: [],
          linkedReminders: [],
          createdAt: now,
          updatedAt: now,
        };
        setContacts((prev) => [created, ...prev]);
        setSelectedId(created.id);
      }
      setFormOpen(false);
      setFeedback({ type: "success", text: result.message });
    });
  };

  const handleDeleteContact = (contact: ContactRecord) => {
    setFeedback(null);
    startTransition(async () => {
      const result = await deleteContactAction(contact.id);
      if (!result.ok) {
        setFeedback({ type: "error", text: result.message });
        return;
      }
      setContacts((prev) => prev.filter((c) => c.id !== contact.id));
      if (selectedId === contact.id) {
        setSelectedId(null);
      }
      setFeedback({ type: "success", text: result.message });
    });
  };

  const handleToggleDisconnect = (contact: ContactRecord) => {
    const nextState = !contact.isDisconnected;
    setFeedback(null);
    startTransition(async () => {
      const result = await disconnectContactAction(contact.id, nextState);
      if (!result.ok) {
        setFeedback({ type: "error", text: result.message });
        return;
      }
      setContacts((prev) =>
        prev.map((c) =>
          c.id === contact.id
            ? {
                ...c,
                isDisconnected: nextState,
                disconnectedAt: nextState ? new Date().toISOString() : null,
              }
            : c
        )
      );
      setFeedback({ type: "success", text: result.message });
    });
  };

  const handleCreateTag = () => {
    if (!newTagName.trim()) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await createContactTagAction({
        name: newTagName.trim(),
        color: newTagColor,
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.message });
        return;
      }
      if (res.data) {
        setTags((prev) => [
          ...prev,
          {
            id: res.data!.id,
            workspaceId: profile.activeWorkspace.isPersonal
              ? null
              : profile.activeWorkspace.id,
            name: res.data!.name,
            color: res.data!.color,
          },
        ]);
      }
      setNewTagName("");
      setFeedback({ type: "success", text: res.message });
    });
  };

  const handleToggleTagOnContact = (contact: ContactRecord, tag: ContactTag) => {
    const hasTag = contact.tags.some((t) => t.id === tag.id);
    startTransition(async () => {
      const res = await toggleContactTagAction({
        contactId: contact.id,
        tagId: tag.id,
        assign: !hasTag,
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.message });
        return;
      }
      setContacts((prev) =>
        prev.map((c) => {
          if (c.id !== contact.id) return c;
          return {
            ...c,
            tags: hasTag
              ? c.tags.filter((t) => t.id !== tag.id)
              : [...c.tags, tag],
          };
        })
      );
    });
  };

  return (
    <DashboardToolShell
      profile={profile}
      notifications={profile.notifications ?? []}
      title="Contacts"
      subtitle={`Manage confirmed Avtive connections and captured business contacts for ${profile.workspaceName}.`}
      badge={`${contacts.filter((c) => !c.isDisconnected).length} Active`}
      activeNav="contacts"
    >
      {!permissions.canView ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
          You do not have permission to view contacts in this workspace. Ask a
          Workspace Owner or Admin to grant Contacts access.
        </div>
      ) : (
        <div className="space-y-5">
          {!tablesReady ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              Contact Management tables require applying the latest V1 database
              migration before contacts can be saved.
            </div>
          ) : null}

          {feedback ? (
            <div
              role="status"
              className={`rounded-xl border px-4 py-2.5 text-xs ${
                feedback.type === "success"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-red-200 bg-red-50 text-red-700"
              }`}
            >
              {feedback.text}
            </div>
          ) : null}

          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
              <div className="relative min-w-[200px] flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by name, company, email, phone, or tag..."
                  className="h-9 w-full rounded-lg border border-gray-200 bg-[#F9FAFB] pr-3 pl-9 text-xs text-gray-800 focus:border-[#335CFF] focus:bg-white focus:outline-none"
                />
              </div>

              <select
                aria-label="Filter by relationship"
                value={relationshipFilter}
                onChange={(e) => setRelationshipFilter(e.target.value)}
                className="h-9 rounded-lg border border-gray-200 bg-white px-2.5 text-xs text-gray-700"
              >
                <option value="all">All Relationships</option>
                <option value="confirmed_avtive_connection">
                  Confirmed Avtive
                </option>
                <option value="captured_contact">Captured Contact</option>
              </select>

              <select
                aria-label="Filter by category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="h-9 rounded-lg border border-gray-200 bg-white px-2.5 text-xs text-gray-700"
              >
                <option value="all">All Categories</option>
                {CONTACT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              {tags.length > 0 ? (
                <select
                  aria-label="Filter by tag"
                  value={tagFilter}
                  onChange={(e) => setTagFilter(e.target.value)}
                  className="h-9 rounded-lg border border-gray-200 bg-white px-2.5 text-xs text-gray-700"
                >
                  <option value="all">All Tags</option>
                  {tags.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              ) : null}

              <label className="inline-flex items-center gap-1.5 text-xs text-gray-600">
                <input
                  type="checkbox"
                  checked={showDisconnected}
                  onChange={(e) => setShowDisconnected(e.target.checked)}
                  className="size-3.5 rounded border-gray-300 text-[#335CFF]"
                />
                <span>Show disconnected</span>
              </label>
            </div>

            <div className="flex items-center gap-2">
              {permissions.canExport ? (
                <Link
                  href="/exports?scope=contacts"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-xs font-medium text-gray-700 hover:bg-gray-50"
                >
                  <Download className="size-3.5" />
                  <span>Export</span>
                </Link>
              ) : null}
              {permissions.canCreate ? (
                <button
                  type="button"
                  onClick={openCreateForm}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#335CFF] px-3.5 text-xs font-semibold text-white hover:bg-[#294EE0]"
                >
                  <Plus className="size-3.5" />
                  <span>Add Contact</span>
                </button>
              ) : null}
            </div>
          </div>

          {/* Tag Bar */}
          {permissions.canCreate ? (
            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-gray-200 bg-white px-4 py-3 shadow-2xs">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-700">
                <Tag className="size-3.5 text-[#335CFF]" />
                <span>Workspace Tags:</span>
              </span>
              {tags.map((tag) => (
                <span
                  key={tag.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-gray-50 px-2.5 py-0.5 text-[11px] font-medium text-gray-700"
                >
                  <span
                    className="size-2 rounded-full"
                    style={{ backgroundColor: tag.color }}
                  />
                  <span>{tag.name}</span>
                </span>
              ))}
              <div className="ml-auto flex items-center gap-1.5">
                <input
                  type="text"
                  value={newTagName}
                  maxLength={40}
                  onChange={(e) => setNewTagName(e.target.value)}
                  placeholder="New tag..."
                  className="h-7 w-32 rounded-md border border-gray-200 px-2 text-xs text-gray-800 focus:border-[#335CFF] focus:outline-none"
                />
                <select
                  aria-label="Tag color"
                  value={newTagColor}
                  onChange={(e) => setNewTagColor(e.target.value)}
                  className="h-7 rounded-md border border-gray-200 bg-white px-1.5 text-xs"
                >
                  {TAG_COLORS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={isPending || !newTagName.trim()}
                  onClick={handleCreateTag}
                  className="h-7 rounded-md bg-gray-900 px-2.5 text-[11px] font-medium text-white hover:bg-gray-800 disabled:opacity-50"
                >
                  Add Tag
                </button>
              </div>
            </div>
          ) : null}

          {/* Contact Directory + Detail Split */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="space-y-2.5 lg:col-span-5">
              {filteredContacts.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-8 text-center">
                  <Users className="mx-auto size-8 text-gray-300" />
                  <p className="mt-2 text-sm font-semibold text-gray-900">
                    No contacts found
                  </p>
                  <p className="mt-1 text-xs text-gray-500">
                    Add a contact manually, scan a business card, or share your
                    Avtive card to collect incoming contacts.
                  </p>
                </div>
              ) : (
                filteredContacts.map((c) => {
                  const active = selectedContact?.id === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedId(c.id)}
                      className={`w-full rounded-2xl border p-4 text-left transition-all ${
                        active
                          ? "border-[#335CFF] bg-blue-50/40 ring-2 ring-[#335CFF]/20"
                          : "border-gray-200 bg-white hover:border-gray-300"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-sm font-semibold text-gray-900">
                              {c.fullName}
                            </p>
                            {c.relationshipType ===
                            "confirmed_avtive_connection" ? (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-[#335CFF]">
                                <UserCheck className="size-2.5" />
                                Avtive
                              </span>
                            ) : (
                              <span className="rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] font-medium text-gray-600">
                                Captured
                              </span>
                            )}
                          </div>
                          {(c.title || c.company) ? (
                            <p className="mt-0.5 truncate text-xs text-gray-500">
                              {[c.title, c.company].filter(Boolean).join(" · ")}
                            </p>
                          ) : null}
                        </div>
                        {c.isDisconnected ? (
                          <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                            Disconnected
                          </span>
                        ) : null}
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-gray-500">
                        <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-medium text-gray-600">
                          {CONNECTION_SOURCE_LABELS[c.source] ?? c.source}
                        </span>
                        {c.category ? (
                          <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700">
                            {c.category}
                          </span>
                        ) : null}
                        {c.tags.map((t) => (
                          <span
                            key={t.id}
                            className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-white px-2 py-0.5 text-[10px] text-gray-700"
                          >
                            <span
                              className="size-1.5 rounded-full"
                              style={{ backgroundColor: t.color }}
                            />
                            {t.name}
                          </span>
                        ))}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Selected Contact Inspector */}
            <div className="lg:col-span-7">
              {selectedContact ? (
                <div className="space-y-5 rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 pb-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-bold text-gray-900">
                          {selectedContact.fullName}
                        </h3>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            selectedContact.relationshipType ===
                            "confirmed_avtive_connection"
                              ? "bg-blue-50 text-[#335CFF]"
                              : "bg-gray-100 text-gray-700"
                          }`}
                        >
                          {selectedContact.relationshipType ===
                          "confirmed_avtive_connection"
                            ? "Confirmed Avtive Connection"
                            : "Captured Contact"}
                        </span>
                      </div>
                      {(selectedContact.title || selectedContact.company) ? (
                        <p className="mt-1 flex items-center gap-1.5 text-xs text-gray-600">
                          <Building2 className="size-3.5 text-gray-400" />
                          <span>
                            {[selectedContact.title, selectedContact.company]
                              .filter(Boolean)
                              .join(" at ")}
                          </span>
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {permissions.canEdit ? (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditForm(selectedContact)}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                          >
                            <Edit3 className="size-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() =>
                              handleToggleDisconnect(selectedContact)
                            }
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 text-xs font-medium text-amber-800 hover:bg-amber-100"
                          >
                            <Unlink className="size-3.5" />
                            <span>
                              {selectedContact.isDisconnected
                                ? "Reconnect"
                                : "Disconnect"}
                            </span>
                          </button>
                        </>
                      ) : null}
                      {permissions.canDelete ? (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleDeleteContact(selectedContact)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 text-xs font-medium text-red-700 hover:bg-red-100"
                        >
                          <Trash2 className="size-3.5" />
                          <span>Delete</span>
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {/* Contact Details Grid */}
                  <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                    {selectedContact.email ? (
                      <div className="flex items-center gap-2 rounded-xl bg-[#F9FAFB] p-3">
                        <Mail className="size-4 text-[#335CFF]" />
                        <a
                          href={`mailto:${selectedContact.email}`}
                          className="truncate font-medium text-gray-800 hover:text-[#335CFF]"
                        >
                          {selectedContact.email}
                        </a>
                      </div>
                    ) : null}
                    {selectedContact.phone ? (
                      <div className="flex items-center gap-2 rounded-xl bg-[#F9FAFB] p-3">
                        <Phone className="size-4 text-[#335CFF]" />
                        <a
                          href={`tel:${selectedContact.phone}`}
                          className="truncate font-medium text-gray-800 hover:text-[#335CFF]"
                        >
                          {selectedContact.phone}
                        </a>
                      </div>
                    ) : null}
                    {selectedContact.website ? (
                      <div className="flex items-center gap-2 rounded-xl bg-[#F9FAFB] p-3">
                        <Globe className="size-4 text-[#335CFF]" />
                        <a
                          href={selectedContact.website}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="truncate font-medium text-[#335CFF] hover:underline"
                        >
                          {selectedContact.website}
                        </a>
                      </div>
                    ) : null}
                    {selectedContact.location ? (
                      <div className="flex items-center gap-2 rounded-xl bg-[#F9FAFB] p-3">
                        <MapPin className="size-4 text-[#335CFF]" />
                        <span className="truncate font-medium text-gray-800">
                          {selectedContact.location}
                        </span>
                      </div>
                    ) : null}
                  </div>

                  {/* Tag Assignment */}
                  {tags.length > 0 && permissions.canEdit ? (
                    <div className="space-y-2 border-t border-gray-100 pt-4">
                      <p className="text-xs font-semibold text-gray-700">
                        Assign Tags
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {tags.map((tag) => {
                          const assigned = selectedContact.tags.some(
                            (t) => t.id === tag.id
                          );
                          return (
                            <button
                              key={tag.id}
                              type="button"
                              disabled={isPending}
                              onClick={() =>
                                handleToggleTagOnContact(selectedContact, tag)
                              }
                              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                                assigned
                                  ? "border-[#335CFF] bg-blue-50 text-[#335CFF]"
                                  : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
                              }`}
                            >
                              <span
                                className="size-2 rounded-full"
                                style={{ backgroundColor: tag.color }}
                              />
                              <span>{tag.name}</span>
                              {assigned ? (
                                <CheckCircle2 className="size-3" />
                              ) : null}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}

                  {/* Notes */}
                  {selectedContact.notes ? (
                    <div className="space-y-1.5 border-t border-gray-100 pt-4">
                      <p className="text-xs font-semibold text-gray-700">
                        Notes
                      </p>
                      <p className="whitespace-pre-wrap rounded-xl bg-[#F9FAFB] p-3 text-xs leading-relaxed text-gray-700">
                        {selectedContact.notes}
                      </p>
                    </div>
                  ) : null}

                  {/* Linked Smart Notes & Reminders */}
                  <div className="grid grid-cols-1 gap-4 border-t border-gray-100 pt-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-800">
                          <FileText className="size-3.5 text-[#335CFF]" />
                          <span>Linked Smart Notes</span>
                        </p>
                        <Link
                          href="/dashboard/notes"
                          className="text-[11px] font-medium text-[#335CFF] hover:underline"
                        >
                          Open Notes
                        </Link>
                      </div>
                      {selectedContact.linkedNotes.length === 0 ? (
                        <p className="rounded-lg bg-[#F9FAFB] px-3 py-2 text-[11px] text-gray-500">
                          No linked Smart Notes yet.
                        </p>
                      ) : (
                        <div className="space-y-1.5">
                          {selectedContact.linkedNotes.map((note) => (
                            <div
                              key={note.id}
                              className="rounded-lg border border-gray-100 bg-[#F9FAFB] p-2.5 text-xs"
                            >
                              <p className="font-semibold text-gray-900">
                                {note.title}
                              </p>
                              {note.summary ? (
                                <p className="mt-0.5 line-clamp-2 text-[11px] text-gray-600">
                                  {note.summary}
                                </p>
                              ) : null}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-800">
                          <BellRing className="size-3.5 text-[#335CFF]" />
                          <span>Reminders &amp; Follow-Ups</span>
                        </p>
                        <Link
                          href="/dashboard/reminders"
                          className="text-[11px] font-medium text-[#335CFF] hover:underline"
                        >
                          Manage
                        </Link>
                      </div>
                      {selectedContact.linkedReminders.length === 0 ? (
                        <p className="rounded-lg bg-[#F9FAFB] px-3 py-2 text-[11px] text-gray-500">
                          Follow-up status: {selectedContact.followUpStatus}.
                        </p>
                      ) : (
                        <div className="space-y-1.5">
                          {selectedContact.linkedReminders.map((rem) => (
                            <div
                              key={rem.id}
                              className="rounded-lg border border-gray-100 bg-[#F9FAFB] p-2.5 text-xs"
                            >
                              <p className="font-semibold text-gray-900">
                                {rem.title}
                              </p>
                              <p className="mt-0.5 text-[11px] text-gray-500">
                                Status: {rem.status} · Due{" "}
                                {new Date(rem.dueAt).toLocaleDateString()}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-10 text-center text-xs text-gray-500">
                  Select a contact from the list to view full details, tags,
                  Smart Notes, and follow-up history.
                </div>
              )}
            </div>
          </div>

          {/* Add/Edit Contact Modal */}
          {formOpen ? (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={form.id ? "Edit Contact" : "Add Contact"}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
              onClick={() => setFormOpen(false)}
            >
              <div
                className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-gray-200 bg-white p-5 shadow-xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="text-base font-semibold text-gray-900">
                    {form.id ? "Edit Contact" : "Add Contact"}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setFormOpen(false)}
                    className="text-gray-400 hover:text-gray-700"
                  >
                    <X className="size-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="text-xs font-medium text-gray-700">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      value={form.fullName}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, fullName: e.target.value }))
                      }
                      className="mt-1 h-9 w-full rounded-lg border border-gray-200 px-3 text-xs text-gray-800"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-gray-700">
                      Job Title
                    </label>
                    <input
                      type="text"
                      value={form.title}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, title: e.target.value }))
                      }
                      className="mt-1 h-9 w-full rounded-lg border border-gray-200 px-3 text-xs text-gray-800"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-gray-700">
                      Company
                    </label>
                    <input
                      type="text"
                      value={form.company}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, company: e.target.value }))
                      }
                      className="mt-1 h-9 w-full rounded-lg border border-gray-200 px-3 text-xs text-gray-800"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-gray-700">
                      Email
                    </label>
                    <input
                      type="email"
                      value={form.email}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, email: e.target.value }))
                      }
                      className="mt-1 h-9 w-full rounded-lg border border-gray-200 px-3 text-xs text-gray-800"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-gray-700">
                      Phone
                    </label>
                    <input
                      type="text"
                      value={form.phone}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, phone: e.target.value }))
                      }
                      className="mt-1 h-9 w-full rounded-lg border border-gray-200 px-3 text-xs text-gray-800"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-gray-700">
                      Website
                    </label>
                    <input
                      type="text"
                      value={form.website}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, website: e.target.value }))
                      }
                      placeholder="https://example.com"
                      className="mt-1 h-9 w-full rounded-lg border border-gray-200 px-3 text-xs text-gray-800"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-gray-700">
                      Location
                    </label>
                    <input
                      type="text"
                      value={form.location}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, location: e.target.value }))
                      }
                      className="mt-1 h-9 w-full rounded-lg border border-gray-200 px-3 text-xs text-gray-800"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-gray-700">
                      Category
                    </label>
                    <select
                      value={form.category}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, category: e.target.value }))
                      }
                      className="mt-1 h-9 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-xs text-gray-800"
                    >
                      <option value="">Uncategorized</option>
                      {CONTACT_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-gray-700">
                      Relationship Type
                    </label>
                    <select
                      value={form.relationshipType}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          relationshipType: e.target
                            .value as ContactRelationshipType,
                        }))
                      }
                      className="mt-1 h-9 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-xs text-gray-800"
                    >
                      <option value="captured_contact">Captured Contact</option>
                      <option value="confirmed_avtive_connection">
                        Confirmed Avtive Connection
                      </option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-xs font-medium text-gray-700">
                      Notes
                    </label>
                    <textarea
                      rows={3}
                      value={form.notes}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, notes: e.target.value }))
                      }
                      className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-xs text-gray-800"
                    />
                  </div>
                </div>

                <div className="mt-5 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setFormOpen(false)}
                    className="h-9 rounded-lg border border-gray-200 px-4 text-xs font-medium text-gray-700 hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isPending || !form.fullName.trim()}
                    onClick={handleSaveContact}
                    className="h-9 rounded-lg bg-[#335CFF] px-4 text-xs font-semibold text-white hover:bg-[#294EE0] disabled:opacity-50"
                  >
                    {isPending ? "Saving..." : "Save Contact"}
                  </button>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </DashboardToolShell>
  );
}
