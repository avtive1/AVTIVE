"use server";

import { revalidatePath } from "next/cache";
import { resolveActiveWorkspaceContext } from "@/features/workspaces/workspaces.queries";
import { canEditWorkspace } from "@/features/workspaces/workspaces.schemas";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import {
  generalSettingsSchema,
  type GeneralSettingsInput,
} from "./cards.schemas";
import {
  isTierAllowed,
  isVCardThemeAllowed,
  normalizeSubscriptionTier,
  type SubscriptionTier,
} from "./cards.types";

export type GeneralSettingsActionResult =
  | {
      ok: true;
      saved: GeneralSettingsInput;
      entitledTier: SubscriptionTier;
    }
  | {
      ok: false;
      formError: string;
      fieldErrors?: Record<string, string>;
    };

/**
 * Server-verified save of General Settings (Language, Subscription Theme, V-Card Theme).
 * Rejects locked subscription tiers or card templates both here and via Postgres trigger.
 */
export async function saveGeneralSettingsAction(
  input: GeneralSettingsInput
): Promise<GeneralSettingsActionResult> {
  const parsed = generalSettingsSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      if (!fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    return {
      ok: false,
      fieldErrors,
      formError:
        parsed.error.issues[0]?.message ?? "Invalid General Settings values.",
    };
  }

  if (!isPublicSupabaseConfigured()) {
    return {
      ok: false,
      formError: "Supabase is not configured in this environment.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      ok: false,
      formError: "Your session has expired. Please sign in again.",
    };
  }

  // Server-side entitlement lookup (defaults strictly to 'basic' if no upgraded row exists)
  let entitledTier: SubscriptionTier = "basic";
  try {
    const { data: entitlement } = await supabase
      .from("user_entitlements")
      .select("tier")
      .eq("user_id", user.id)
      .maybeSingle();

    if (entitlement?.tier) {
      entitledTier = normalizeSubscriptionTier(entitlement.tier);
    }
  } catch {
    entitledTier = "basic";
  }

  if (!isTierAllowed(parsed.data.subscriptionTheme, entitledTier)) {
    return {
      ok: false,
      formError: `${parsed.data.subscriptionTheme.toUpperCase()} subscription themes are locked on your current ${entitledTier.toUpperCase()} plan.`,
    };
  }

  if (!isVCardThemeAllowed(parsed.data.vcardTheme, entitledTier)) {
    return {
      ok: false,
      formError: `This V-Card design is locked on your current ${entitledTier.toUpperCase()} plan. Choose an unlocked theme.`,
    };
  }

  const now = new Date().toISOString();
  const wsCtx = await resolveActiveWorkspaceContext(user.id);
  if (wsCtx.workspaceId) {
    if (!canEditWorkspace(wsCtx.role)) {
      return {
        ok: false,
        formError:
          "Only workspace owners and admins can change this workspace's card theme.",
      };
    }
    await supabase.from("workspace_cards").upsert(
      {
        workspace_id: wsCtx.workspaceId,
        vcard_theme: parsed.data.vcardTheme,
        updated_at: now,
      },
      { onConflict: "workspace_id" }
    );
  }

  const { error } = await supabase.from("user_settings").upsert(
    {
      user_id: user.id,
      language: parsed.data.language,
      subscription_theme: parsed.data.subscriptionTheme,
      vcard_theme: parsed.data.vcardTheme,
      updated_at: now,
    },
    { onConflict: "user_id" }
  );

  if (error) {
    return {
      ok: false,
      formError: error.message || "Unable to save General Settings.",
    };
  }

  revalidatePath("/settings");
  revalidatePath("/profile");
  revalidatePath("/dashboard");

  return {
    ok: true,
    saved: parsed.data,
    entitledTier,
  };
}
