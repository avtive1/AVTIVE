"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Sparkles } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  buildAuthFlowHref,
  extractAttributionParams,
} from "../account-type-intent";
import { sanitizeRedirectPath } from "../auth.schemas";
import { AuthSplitLayout } from "./AuthSplitLayout";
import { SocialLoginButtons } from "./SocialLoginButtons";

/**
 * Approved Welcome Back entry screen (Avtive_Product_Workflow_v0.2.md + Figma).
 * - Displays Avtive logo and original hand illustration artwork in the branding panel.
 * - Uses one Avtive account for every user (no Individual vs. Team radio choice).
 * - Provides direct Continue with Google, Sign Up (-> /signup Team/Individual selection),
 *   and Login (-> /login) entry points while preserving safe attribution params.
 */
export function AccountTypeEntry() {
  const searchParams = useSearchParams();
  const [socialError, setSocialError] = useState("");
  const nextPath = sanitizeRedirectPath(searchParams.get("next"), "");
  const invitedEmail = (searchParams.get("email") ?? "").trim();
  const attribution = extractAttributionParams(searchParams);

  const signupHref = buildAuthFlowHref("/signup", {
    next: nextPath || null,
    email: invitedEmail || null,
    attribution,
  });
  const loginHref = buildAuthFlowHref("/login", {
    next: nextPath || null,
    email: invitedEmail || null,
    attribution,
  });

  return (
    <AuthSplitLayout
      variant="cloud"
      showBackButton={false}
      showHandArtwork
    >
      <div className="flex flex-col items-center gap-6">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-blue-100 bg-blue-50/70 px-3 py-1 text-xs font-medium text-[#335CFF]">
          <Sparkles className="size-3.5" />
          <span>Welcome Back · One Avtive Account</span>
        </div>

        <div className="space-y-2 text-center">
          <h1 className="text-[22px] leading-snug font-semibold tracking-tight text-gray-900 sm:text-2xl">
            Avtive helps you collect and share your business info at every event.
          </h1>
          <p className="text-sm text-gray-500">
            Sign in or create one Avtive account for your digital business card.
            Create or join team and business workspaces anytime.
          </p>
        </div>

        <div className="h-px w-full bg-gray-100" />

        {socialError ? (
          <Alert variant="error" className="w-full text-xs">
            {socialError}
          </Alert>
        ) : null}

        <SocialLoginButtons
          onError={setSocialError}
          nextPath={nextPath || undefined}
        />

        <div className="flex w-full flex-col gap-3">
          <Button
            asChild
            className="h-11 w-full rounded-lg bg-[#335CFF] text-sm font-semibold text-white hover:bg-[#294EE0]"
          >
            <Link href={signupHref}>
              <span>Sign Up</span>
              <ArrowRight className="size-4" />
            </Link>
          </Button>

          <Button
            asChild
            variant="outline"
            className="h-11 w-full rounded-lg border-gray-200 bg-white text-sm font-medium text-gray-800 hover:bg-gray-50"
          >
            <Link href={loginHref}>Login</Link>
          </Button>
        </div>

        <p className="text-center text-xs text-gray-500">
          Invited to a workspace? Sign in or create your Avtive account — your
          invitation link will take you right back.
        </p>
      </div>
    </AuthSplitLayout>
  );
}
