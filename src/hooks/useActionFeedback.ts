"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type ActionFeedbackState = "idle" | "pending" | "saved" | "error";

export type ActionButtonLabels = {
  idle: string;
  pending: string;
  saved: string;
  error?: string;
};

/**
 * Tracks asynchronous save/update/apply/add/upload button state so buttons show:
 * idle -> pending ("Saving...") -> saved ("Saved ✓") only after server success,
 * stay saved until the user modifies the serialized form snapshot again, and
 * show an error state on failure without ever falsely reporting success.
 */
export function useActionFeedback(currentSignature: string) {
  const [state, setState] = useState<ActionFeedbackState>("idle");
  const savedSignatureRef = useRef<string | null>(null);
  const errorResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (errorResetTimerRef.current) {
        clearTimeout(errorResetTimerRef.current);
      }
    };
  }, []);

  // Automatically reset "Saved ✓" / "Updated ✓" back to idle once the user edits data again
  useEffect(() => {
    if (
      state === "saved" &&
      savedSignatureRef.current !== null &&
      currentSignature !== savedSignatureRef.current
    ) {
      savedSignatureRef.current = null;
      setState("idle");
    }
  }, [currentSignature, state]);

  const start = useCallback(() => {
    if (errorResetTimerRef.current) {
      clearTimeout(errorResetTimerRef.current);
      errorResetTimerRef.current = null;
    }
    setState("pending");
  }, []);

  const succeed = useCallback(
    (nextSignature?: string) => {
      if (errorResetTimerRef.current) {
        clearTimeout(errorResetTimerRef.current);
        errorResetTimerRef.current = null;
      }
      savedSignatureRef.current = nextSignature ?? currentSignature;
      setState("saved");
    },
    [currentSignature]
  );

  const fail = useCallback(() => {
    savedSignatureRef.current = null;
    setState("error");
    if (errorResetTimerRef.current) {
      clearTimeout(errorResetTimerRef.current);
    }
    errorResetTimerRef.current = setTimeout(() => {
      setState((prev) => (prev === "error" ? "idle" : prev));
      errorResetTimerRef.current = null;
    }, 4000);
  }, []);

  const reset = useCallback(() => {
    if (errorResetTimerRef.current) {
      clearTimeout(errorResetTimerRef.current);
      errorResetTimerRef.current = null;
    }
    savedSignatureRef.current = null;
    setState("idle");
  }, []);

  const getLabel = useCallback(
    (labels: ActionButtonLabels): string => {
      if (state === "pending") return labels.pending;
      if (state === "saved") return labels.saved;
      if (state === "error") return labels.error ?? labels.idle;
      return labels.idle;
    },
    [state]
  );

  return {
    state,
    isPending: state === "pending",
    isSaved: state === "saved",
    isError: state === "error",
    start,
    succeed,
    fail,
    reset,
    getLabel,
  };
}

/**
 * Pure label helper usable in tests and simple components.
 */
export function resolveActionButtonLabel(
  state: ActionFeedbackState,
  labels: ActionButtonLabels
): string {
  if (state === "pending") return labels.pending;
  if (state === "saved") return labels.saved;
  if (state === "error") return labels.error ?? labels.idle;
  return labels.idle;
}
