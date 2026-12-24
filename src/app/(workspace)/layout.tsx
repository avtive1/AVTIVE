import type { ReactNode } from "react";
import { requireAuthenticatedUser } from "@/features/auth/auth.queries";
import { SessionTimeoutGuard } from "@/features/auth/components/SessionTimeoutGuard";

export const dynamic = "force-dynamic";

/**
 * Protects all authenticated workspace routes (onboarding and dashboard)
 * and enforces the centralized inactivity session timeout guard.
 */
export default async function WorkspaceLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requireAuthenticatedUser();
  return (
    <>
      <SessionTimeoutGuard />
      {children}
    </>
  );
}
