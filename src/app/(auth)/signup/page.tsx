import { Suspense } from "react";
import { AccountTypeSelection } from "@/features/auth/components/AccountTypeSelection";

export default function SignupPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F9FAFB] text-sm text-gray-500">
          Loading account options...
        </div>
      }
    >
      <AccountTypeSelection />
    </Suspense>
  );
}
