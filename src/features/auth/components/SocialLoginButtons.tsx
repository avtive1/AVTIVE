"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Script from "next/script";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { getConfiguredOAuthProviders, getGoogleClientId } from "@/lib/env";
import {
  signInWithGoogleIdToken,
  signInWithOAuthProvider,
} from "../auth.actions";
import type { AccountType, OAuthProvider } from "../auth.types";
import {
  GOOGLE_GSI_SCRIPT_SRC,
  generateGoogleNoncePair,
  getGoogleButtonWidth,
  type GoogleCredentialResponse,
} from "../google-identity";

type SocialLoginButtonsProps = {
  onError?: (message: string) => void;
  nextPath?: string;
  accountType?: AccountType;
};

/**
 * Renders social sign-in controls ONLY for explicitly configured providers.
 *
 * - Google uses official Google Identity Services (GIS) with Supabase
 *   `signInWithIdToken()` and a fresh SHA-256 nonce when
 *   `NEXT_PUBLIC_GOOGLE_CLIENT_ID` is configured, keeping the browser off the
 *   Supabase `/auth/v1/authorize` redirect screen.
 * - Falls back to the legacy Supabase OAuth redirect for Google only when
 *   `NEXT_PUBLIC_GOOGLE_CLIENT_ID` is unset.
 * - Apple and LinkedIn continue using `signInWithOAuthProvider()`.
 */
export function SocialLoginButtons({
  onError,
  nextPath,
  accountType,
}: SocialLoginButtonsProps) {
  const router = useRouter();
  const [loadingProvider, setLoadingProvider] = useState<OAuthProvider | null>(
    null
  );
  const [gisReady, setGisReady] = useState(false);
  const [gisError, setGisError] = useState<string | null>(null);

  const providers = getConfiguredOAuthProviders();
  const googleClientId = getGoogleClientId();
  const useGoogleGis = providers.google && googleClientId !== null;
  const hasAnyProvider =
    providers.apple || providers.google || providers.linkedin;

  const buttonContainerRef = useRef<HTMLDivElement | null>(null);
  const rawNonceRef = useRef<string | null>(null);
  const initializedHashRef = useRef<string | null>(null);
  const initSeqRef = useRef(0);
  const authInFlightRef = useRef(false);
  const isMountedRef = useRef(true);
  const renderedWidthRef = useRef<number | null>(null);

  // Latest props ref so the singleton GIS callback always reads fresh context.
  const latestPropsRef = useRef({ onError, nextPath, accountType, router });
  useEffect(() => {
    latestPropsRef.current = { onError, nextPath, accountType, router };
  });

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const renderOfficialButton = useCallback((widthPx?: number) => {
    const gsi = window.google?.accounts?.id;
    const container = buttonContainerRef.current;
    if (!gsi || !container) return;

    const measuredWidth =
      widthPx ?? getGoogleButtonWidth(container.getBoundingClientRect().width);

    if (
      renderedWidthRef.current === measuredWidth &&
      container.childElementCount > 0
    ) {
      return;
    }

    container.innerHTML = "";
    gsi.renderButton(container, {
      type: "standard",
      theme: "outline",
      size: "large",
      text: "continue_with",
      shape: "rectangular",
      logo_alignment: "center",
      width: measuredWidth,
    });
    renderedWidthRef.current = measuredWidth;
  }, []);

  const initializeGoogleGisRef = useRef<
    ((forceNewNonce?: boolean) => Promise<void>) | null
  >(null);

  const handleCredentialCallback = useCallback(
    async (response: GoogleCredentialResponse) => {
      if (authInFlightRef.current) return;

      const {
        onError: notifyError,
        nextPath: currentNextPath,
        accountType: currentAccountType,
        router: currentRouter,
      } = latestPropsRef.current;

      const credential = response?.credential?.trim() ?? "";
      if (!credential) {
        notifyError?.("Google sign-in was cancelled. Please try again.");
        await initializeGoogleGisRef.current?.(true);
        return;
      }

      const rawNonce = rawNonceRef.current;
      // Consume the nonce immediately so each attempt uses a fresh nonce.
      rawNonceRef.current = null;
      if (!rawNonce) {
        notifyError?.(
          "Google sign-in session expired. Please click the button to try again."
        );
        await initializeGoogleGisRef.current?.(true);
        return;
      }

      authInFlightRef.current = true;
      setLoadingProvider("google");
      setGisError(null);

      try {
        const result = await signInWithGoogleIdToken({
          credential,
          nonce: rawNonce,
          next: currentNextPath,
          accountType: currentAccountType,
        });

        if (!result.ok) {
          authInFlightRef.current = false;
          if (isMountedRef.current) {
            setLoadingProvider(null);
            notifyError?.(result.formError);
            await initializeGoogleGisRef.current?.(true);
          }
          return;
        }

        currentRouter.push(result.redirectTo);
        currentRouter.refresh();
      } catch {
        authInFlightRef.current = false;
        if (isMountedRef.current) {
          setLoadingProvider(null);
          notifyError?.("Unable to complete Google sign-in. Please try again.");
          await initializeGoogleGisRef.current?.(true);
        }
      }
    },
    []
  );

  const initializeGoogleGis = useCallback(
    async (forceNewNonce = false) => {
      if (!useGoogleGis || !googleClientId) return;
      const gsi = window.google?.accounts?.id;
      if (!gsi) return;

      if (!forceNewNonce && initializedHashRef.current && rawNonceRef.current) {
        renderOfficialButton();
        if (isMountedRef.current) {
          setGisReady(true);
        }
        return;
      }

      const seq = initSeqRef.current + 1;
      initSeqRef.current = seq;

      try {
        const { rawNonce, hashedNonce } = await generateGoogleNoncePair();
        if (!isMountedRef.current || initSeqRef.current !== seq) {
          return;
        }

        rawNonceRef.current = rawNonce;
        initializedHashRef.current = hashedNonce;
        renderedWidthRef.current = null;

        gsi.initialize({
          client_id: googleClientId,
          nonce: hashedNonce,
          callback: (response) => {
            void handleCredentialCallback(response);
          },
          use_fedcm_for_prompt: true,
          auto_select: false,
          cancel_on_tap_outside: true,
          ux_mode: "popup",
        });

        renderOfficialButton();
        setGisError(null);
        setGisReady(true);
      } catch (err) {
        if (!isMountedRef.current || initSeqRef.current !== seq) {
          return;
        }
        const message =
          err instanceof Error && err.message
            ? err.message
            : "Unable to initialize Google Sign-In. Please refresh and try again.";
        setGisError(message);
        latestPropsRef.current.onError?.(message);
      }
    },
    [googleClientId, handleCredentialCallback, renderOfficialButton, useGoogleGis]
  );

  useEffect(() => {
    initializeGoogleGisRef.current = initializeGoogleGis;
  }, [initializeGoogleGis]);

  // Handle cached GIS script when navigating between auth pages in the SPA.
  useEffect(() => {
    if (!useGoogleGis) return;
    if (!window.google?.accounts?.id) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) {
        void initializeGoogleGis(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [initializeGoogleGis, useGoogleGis]);

  // Keep Google's official button width responsive without regenerating the nonce.
  useEffect(() => {
    if (!useGoogleGis || !gisReady) return;
    const container = buttonContainerRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (typeof width === "number" && width > 0) {
        renderOfficialButton(getGoogleButtonWidth(width));
      }
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [gisReady, renderOfficialButton, useGoogleGis]);

  const handleScriptReady = useCallback(() => {
    void initializeGoogleGis(false);
  }, [initializeGoogleGis]);

  const handleScriptError = useCallback(() => {
    if (!isMountedRef.current) return;
    const message =
      "Unable to load Google Sign-In right now. Check your network or content blocker, or use email and password instead.";
    setGisError(message);
    latestPropsRef.current.onError?.(message);
  }, []);

  if (!hasAnyProvider) {
    return null;
  }

  const handleOAuth = async (provider: OAuthProvider) => {
    if (loadingProvider !== null) return;
    setLoadingProvider(provider);
    const result = await signInWithOAuthProvider(provider, {
      next: nextPath,
      accountType,
    });
    if (!result.ok) {
      onError?.(result.formError);
      setLoadingProvider(null);
    }
  };

  const hasOtherProviders = providers.apple || providers.linkedin;
  const enabledCount =
    Number(providers.apple) +
    Number(providers.google) +
    Number(providers.linkedin);
  const singleGoogleOnly = enabledCount === 1 && providers.google;

  return (
    <>
      {useGoogleGis ? (
        <Script
          src={GOOGLE_GSI_SCRIPT_SRC}
          strategy="afterInteractive"
          onReady={handleScriptReady}
          onError={handleScriptError}
        />
      ) : null}

      <div className="flex w-full flex-col items-center gap-3">
        {useGoogleGis ? (
          <div className="relative flex w-full flex-col items-center justify-center">
            <div
              ref={buttonContainerRef}
              aria-busy={loadingProvider === "google"}
              data-testid="google-gsi-button"
              className={`flex min-h-[40px] w-full max-w-[400px] items-center justify-center transition-opacity ${
                loadingProvider !== null
                  ? "pointer-events-none opacity-60"
                  : ""
              }`}
            />
            {!gisReady && !gisError ? (
              <div
                role="status"
                aria-label="Loading Google Sign-In"
                className="pointer-events-none absolute inset-0 mx-auto flex h-[40px] w-full max-w-[400px] items-center justify-center gap-2 rounded-[4px] border border-gray-200 bg-white text-xs font-medium text-gray-500"
              >
                <Loader2
                  className="size-4 animate-spin text-[#335CFF]"
                  aria-hidden="true"
                />
                <span>Loading Google Sign-In...</span>
              </div>
            ) : null}
          </div>
        ) : null}

        {!useGoogleGis || hasOtherProviders ? (
          <div className="flex w-full items-center justify-center gap-3">
            {providers.apple ? (
              <Button
                type="button"
                variant="outline"
                aria-label="Continue with Apple"
                disabled={loadingProvider !== null}
                onClick={() => handleOAuth("apple")}
                className="h-10 flex-1 rounded-lg border-gray-200 bg-white hover:bg-gray-50"
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.53 9.42 7.82c1.32.07 2.22.72 2.98.77.99-.2 1.94-.87 3-.94 1.24-.08 2.18.33 2.82 1.04-2.58 1.56-1.97 4.97.57 5.93-.54 1.36-1.23 2.7-2.74 2.72zM12.03 7.8c-.15-2.3 1.66-4.2 3.82-4.4.29 2.66-2.37 4.63-3.82 4.4z" />
                </svg>
              </Button>
            ) : null}

            {providers.google && !useGoogleGis ? (
              <Button
                type="button"
                variant="outline"
                aria-label="Continue with Google"
                aria-busy={loadingProvider === "google"}
                disabled={loadingProvider !== null}
                onClick={() => handleOAuth("google")}
                className="h-10 flex-1 gap-2 rounded-lg border-gray-200 bg-white text-xs font-medium text-gray-700 hover:bg-gray-50 sm:text-sm"
              >
                {loadingProvider === "google" ? (
                  <Loader2
                    className="size-4 animate-spin text-[#335CFF]"
                    aria-hidden="true"
                  />
                ) : (
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
                      fill="#4285F4"
                    />
                    <path
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      fill="#34A853"
                    />
                    <path
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                      fill="#FBBC05"
                    />
                    <path
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                      fill="#EA4335"
                    />
                  </svg>
                )}
                {singleGoogleOnly ? (
                  <span>
                    {loadingProvider === "google"
                      ? "Connecting to Avtive..."
                      : "Continue with Google"}
                  </span>
                ) : null}
              </Button>
            ) : null}

            {providers.linkedin ? (
              <Button
                type="button"
                variant="outline"
                aria-label="Continue with LinkedIn"
                disabled={loadingProvider !== null}
                onClick={() => handleOAuth("linkedin_oidc")}
                className="h-10 flex-1 rounded-lg border-gray-200 bg-white hover:bg-gray-50"
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="#0A66C2"
                  aria-hidden="true"
                >
                  <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 1 1-2.063-2.065 2.064 2.064 0 0 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
                </svg>
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      {loadingProvider && (useGoogleGis || !singleGoogleOnly) ? (
        <p
          role="status"
          className="flex items-center justify-center gap-1.5 text-xs font-medium text-[#335CFF]"
        >
          <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          <span>Connecting to Avtive...</span>
        </p>
      ) : null}

      <div className="flex w-full items-center gap-3">
        <Separator className="flex-1 bg-gray-200" />
        <span className="text-[11px] font-medium uppercase tracking-wider text-gray-400">
          OR
        </span>
        <Separator className="flex-1 bg-gray-200" />
      </div>
    </>
  );
}
