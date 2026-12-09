import { Suspense } from "react";
import { VerifyEmailForm } from "@/features/auth/components/VerifyEmailForm";

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F9FAFB] text-sm text-gray-500">
          Loading verification screen...
        </div>
      }
    >
      <VerifyEmailForm />
    </Suspense>
  );
}
