import type { ConnectionSource, FollowUpDeliveryStatus } from "@/features/leads/leads.types";

export type ContactRelationshipType =
  | "confirmed_avtive_connection"
  | "captured_contact";

export type ContactTag = {
  id: string;
  workspaceId: string | null;
  name: string;
  color: string;
};

export type ContactLinkedNote = {
  id: string;
  title: string;
  meetingDate: string;
  summary: string;
};

export type ContactLinkedReminder = {
  id: string;
  title: string;
  dueAt: string;
  status: string;
  reminderType: string;
};

export type ContactRecord = {
  id: string;
  workspaceId: string | null;
  connectionId: string | null;
  matchedUserId: string | null;
  relationshipType: ContactRelationshipType;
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
  source: ConnectionSource;
  isDisconnected: boolean;
  disconnectedAt: string | null;
  tags: ContactTag[];
  followUpStatus: FollowUpDeliveryStatus;
  connectionStatus: "pending" | "accepted" | "rejected" | null;
  linkedNotes: ContactLinkedNote[];
  linkedReminders: ContactLinkedReminder[];
  createdAt: string;
  updatedAt: string;
};

export const CONTACT_CATEGORIES = [
  "Client",
  "Prospect",
  "Partner",
  "Investor",
  "Recruiter",
  "Vendor",
  "Colleague",
  "Event Lead",
  "Other",
] as const;

export const TAG_COLORS = [
  "#335CFF",
  "#10B981",
  "#F59E0B",
  "#EF4444",
  "#8B5CF6",
  "#0EA5E9",
  "#EC4899",
  "#64748B",
] as const;
