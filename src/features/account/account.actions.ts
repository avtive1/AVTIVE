"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getActiveAccountSuspension } from "@/features/auth/auth.queries";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password."),
  newPassword: z
    .string()
    .min(8, "New password must be at least 8 characters.")
    .regex(/[A-Z]/, "New password must include at least one uppercase letter.")
    .regex(/[a-z]/, "New password must include at least one lowercase letter.")
    .regex(/[0-9]/, "New password must include at least one number."),
});

export async function changePasswordAction(input: {
  currentPassword: string;
  newPassword: string;
}): Promise<{ ok: boolean; message: string }> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, message: "Supabase backend is not configured." };
  }

  const parsed = changePasswordSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Invalid password.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !user.email) {
    return { ok: false, message: "Your session has expired. Please sign in again." };
  }
  const suspension = await getActiveAccountSuspension(user.id);
  if (suspension.suspended) {
    return { ok: false, message: "Your account is currently suspended." };
  }

  // Re-authenticate with current password before updating password
  const { error: verifyErr } = await supabase.auth.signInWithPassword({
    email: user.email,
    password: parsed.data.currentPassword,
  });
  if (verifyErr) {
    return { ok: false, message: "Your current password is incorrect." };
  }

  const { error: updateErr } = await supabase.auth.updateUser({
    password: parsed.data.newPassword,
  });
  if (updateErr) {
    return {
      ok: false,
      message: updateErr.message || "Unable to update password.",
    };
  }

  return { ok: true, message: "Your password has been updated." };
}

export async function requestAccountLifecycleAction(input: {
  requestType: "deactivation" | "deletion";
  reason?: string;
}): Promise<{ ok: boolean; id?: string; message: string }> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, message: "Supabase backend is not configured." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, message: "Your session has expired. Please sign in again." };
  }
  const suspension = await getActiveAccountSuspension(user.id);
  if (suspension.suspended) {
    return { ok: false, message: "Your account is currently suspended." };
  }

  const dbRequestType =
    input.requestType === "deletion" ? "delete" : "deactivate";
  const now = new Date().toISOString();
  const { data: inserted, error } = await supabase
    .from("account_lifecycle_requests")
    .insert({
      user_id: user.id,
      request_type: dbRequestType,
      reason: input.reason?.trim().slice(0, 500) || null,
      status: "active",
      requested_at: now,
    })
    .select("id")
    .single();

  if (error || !inserted) {
    return {
      ok: false,
      message:
        error?.code === "PGRST205" || error?.code === "42P01"
          ? "Account lifecycle controls require applying the latest V1 database migration."
          : error?.message || "Unable to record account request.",
    };
  }

  // Hide personal public card immediately when temporarily deactivated
  if (input.requestType === "deactivation") {
    await supabase
      .from("profiles")
      .update({ is_public: false, updated_at: now })
      .eq("id", user.id);
  }

  revalidatePath("/account");
  revalidatePath("/profile");
  return {
    ok: true,
    id: inserted.id,
    message:
      input.requestType === "deactivation"
        ? "Account temporarily deactivated and your public card has been hidden. All your data is preserved and you can reactivate anytime."
        : "Permanent account deletion request recorded. Other workspace members' personal Avtive accounts are never affected.",
  };
}

export async function cancelAccountLifecycleAction(
  requestId: string
): Promise<{ ok: boolean; message: string }> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, message: "Supabase backend is not configured." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, message: "Your session has expired. Please sign in again." };
  }
  const suspension = await getActiveAccountSuspension(user.id);
  if (suspension.suspended) {
    return { ok: false, message: "Your account is currently suspended." };
  }

  const { data: existingRequest } = await supabase
    .from("account_lifecycle_requests")
    .select("id, request_type")
    .eq("id", requestId)
    .eq("user_id", user.id)
    .maybeSingle();

  const now = new Date().toISOString();
  const { error } = await supabase
    .from("account_lifecycle_requests")
    .update({ status: "cancelled", updated_at: now })
    .eq("id", requestId)
    .eq("user_id", user.id);

  if (error) {
    return { ok: false, message: error.message };
  }

  // Only re-publish the personal card when cancelling a temporary deactivation
  // (never silently publish an intentionally hidden card when cancelling a deletion request).
  if (
    existingRequest?.request_type === "deactivate" ||
    existingRequest?.request_type === "deactivation"
  ) {
    await supabase
      .from("profiles")
      .update({ is_public: true, updated_at: now })
      .eq("id", user.id);
  }

  revalidatePath("/account");
  revalidatePath("/profile");
  return {
    ok: true,
    message:
      existingRequest?.request_type === "delete" ||
      existingRequest?.request_type === "deletion"
        ? "Account deletion request cancelled."
        : "Account deactivation cancelled and your public card is visible again.",
  };
}
