"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { User, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  buildAuthFlowHref,
  extractAttributionParams,
  getServerPendingAccountType,
  parseAccountTypeParam,
  readPendingAccountType,
  savePendingAccountType,
  subscribePendingAccountType,
} from "../account-type-intent";
import { sanitizeRedirectPath } from "../auth.schemas";
import type { AccountType } from "../auth.types";
import { AuthSplitLayout } from "./AuthSplitLayout";

/**
 * Account-type selection screen matching docs/design-reference/Avtive.pdf Page 18
 * (Figma node 1301:21480).
 *
 * - Defaults to "My Self" per Figma reference unless ?accountType=team or
 *   returning from /register with a pending selection.
 * - Captures onboarding intent ("self" | "team") without granting any security role.
 * - Supports WCAG APG radiogroup keyboard navigation (ArrowUp/Down/Left/Right).
 */
export function AccountTypeSelection() {
  const router = useRouter();
  const t = useTranslations("auth");
  const searchParams = useSearchParams();
  const queryAccountType = parseAccountTypeParam(
    searchParams.get("accountType")
  );
  const nextPath = sanitizeRedirectPath(searchParams.get("next"), "");
  const invitedEmail = (searchParams.get("email") ?? "").trim();
  const attribution = extractAttributionParams(searchParams);

  const storedAccountType = useSyncExternalStore(
    subscribePendingAccountType,
    readPendingAccountType,
    getServerPendingAccountType
  );
  const [manualSelection, setManualSelection] = useState<AccountType | null>(
    null
  );

  const selected: AccountType =
    manualSelection ?? queryAccountType ?? storedAccountType ?? "self";

  const teamRef = useRef<HTMLButtonElement | null>(null);
  const selfRef = useRef<HTMLButtonElement | null>(null);

  const isWorkspaceInviteFlow =
    nextPath.startsWith("/workspaces/invite/") ||
    nextPath.startsWith("/join-workspace/");

  useEffect(() => {
    if (isWorkspaceInviteFlow) {
      const registerHref = buildAuthFlowHref("/register", {
        accountType: "self",
        next: nextPath,
        email: invitedEmail || null,
        attribution,
      });
      router.replace(registerHref);
      return;
    }
    if (queryAccountType) {
      savePendingAccountType(queryAccountType);
    }
  }, [isWorkspaceInviteFlow, nextPath, invitedEmail, attribution, router, queryAccountType]);

  const handleSelect = (nextType: AccountType) => {
    setManualSelection(nextType);
    savePendingAccountType(nextType);
  };

  const handleGetStarted = () => {
    savePendingAccountType(selected);
    const registerHref = buildAuthFlowHref("/register", {
      accountType: selected,
      next: nextPath || null,
      email: invitedEmail || null,
      attribution,
    });
    router.push(registerHref);
  };

  const handleRadioKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (
      e.key === "ArrowDown" ||
      e.key === "ArrowUp" ||
      e.key === "ArrowLeft" ||
      e.key === "ArrowRight"
    ) {
      e.preventDefault();
      const next: AccountType = selected === "team" ? "self" : "team";
      handleSelect(next);
      if (next === "team") {
        teamRef.current?.focus();
      } else {
        selfRef.current?.focus();
      }
    }
  };

  const loginHref = buildAuthFlowHref("/login", {
    next: nextPath || null,
    email: invitedEmail || null,
    attribution,
  });

  return (
    <AuthSplitLayout
      variant="cloud"
      backFallbackHref="/"
      showHandArtwork
      leftArtwork={{
        src: "/images/marketing/auth-hero-portrait.png",
        alt: "Professional checking her smartphone while holding coffee outside a modern building",
        width: 1024,
        height: 1536,
      }}
    >
      <div className="flex flex-col items-center gap-6">
        <div className="space-y-2 text-center">
          <h1 className="text-[22px] leading-snug font-semibold tracking-tight text-gray-900 sm:text-2xl">
            {t("accountSelectionTitle")}
          </h1>
          <p className="text-sm text-gray-500">{t("accountSelectionPrompt")}</p>
        </div>

        <div className="h-px w-full bg-gray-100" />

        <div
          role="radiogroup"
          aria-label={t("accountSelectionPrompt")}
          className="flex w-full flex-col gap-3"
        >
          <button
            ref={selfRef}
            type="button"
            role="radio"
            aria-checked={selected === "self"}
            tabIndex={selected === "self" ? 0 : -1}
            onClick={() => handleSelect("self")}
            onKeyDown={handleRadioKeyDown}
            className={`flex w-full items-center gap-3.5 rounded-xl border p-4 text-left transition-all ${
              selected === "self"
                ? "border-[#335CFF] bg-white ring-1 ring-[#335CFF]/15"
                : "border-gray-200 bg-white hover:border-gray-300"
            }`}
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-600">
              <User className="size-4" />
            </span>

            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-gray-900">
                {t("mySelfTitle")}
              </span>
              <span className="block text-xs text-gray-500">
                {t("mySelfDesc")}
              </span>
            </span>

            <span
              aria-hidden="true"
              className={`flex size-[18px] shrink-0 items-center justify-center rounded-full transition-all ${
                selected === "self"
                  ? "border-[5px] border-[#335CFF] bg-white"
                  : "border-2 border-gray-200 bg-gray-100/80"
              }`}
            >
              {selected !== "self" ? (
                <span className="size-1.5 rounded-full bg-white" />
              ) : null}
            </span>
          </button>

          <button
            ref={teamRef}
            type="button"
            role="radio"
            aria-checked={selected === "team"}
            tabIndex={selected === "team" ? 0 : -1}
            onClick={() => handleSelect("team")}
            onKeyDown={handleRadioKeyDown}
            className={`flex w-full items-center gap-3.5 rounded-xl border p-4 text-left transition-all ${
              selected === "team"
                ? "border-[#335CFF] bg-white ring-1 ring-[#335CFF]/15"
                : "border-gray-200 bg-white hover:border-gray-300"
            }`}
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-600">
              <Users className="size-4" />
            </span>

            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-gray-900">
                {t("myTeamTitle")}
              </span>
              <span className="block text-xs text-gray-500">
                {t("myTeamDesc")}
              </span>
            </span>

            <span
              aria-hidden="true"
              className={`flex size-[18px] shrink-0 items-center justify-center rounded-full transition-all ${
                selected === "team"
                  ? "border-[5px] border-[#335CFF] bg-white"
                  : "border-2 border-gray-200 bg-gray-100/80"
              }`}
            >
              {selected !== "team" ? (
                <span className="size-1.5 rounded-full bg-white" />
              ) : null}
            </span>
          </button>
        </div>

        <Button
          type="button"
          onClick={handleGetStarted}
          className="h-11 w-full rounded-lg bg-[#335CFF] text-sm font-medium text-white hover:bg-[#294EE0]"
        >
          {t("getStarted")}
        </Button>

        <p className="text-sm text-gray-500">
          {t("alreadyHaveAccount")}{" "}
          <Link
            href={loginHref}
            className="font-medium text-gray-900 underline underline-offset-4 hover:text-[#335CFF]"
          >
            {t("login")}
          </Link>
        </p>
      </div>
    </AuthSplitLayout>
  );
}
