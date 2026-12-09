import type { ReactNode } from "react";
import { requireAuthenticatedUser } from "@/features/auth/auth.queries";

export const dynamic = "force-dynamic";

/**
 * Protects all authenticated workspace routes (onboarding and dashboard).
 */
export default async function WorkspaceLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requireAuthenticatedUser();
  return <>{children}</>;
}
