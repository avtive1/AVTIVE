import type { Metadata } from "next";
import { AccountTypeEntry } from "@/features/auth/components/AccountTypeEntry";

export const metadata: Metadata = {
  title: "Welcome | Avtive",
  description:
    "Sign in or create one Avtive account for your digital business card and team workspaces.",
};

export default function WelcomePage() {
  return <AccountTypeEntry />;
}
