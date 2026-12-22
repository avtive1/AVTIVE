import type { ReactNode } from "react";

export default function MarketingLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <div className="avtive-marketing min-h-dvh bg-white text-foreground">
      {children}
    </div>
  );
}
