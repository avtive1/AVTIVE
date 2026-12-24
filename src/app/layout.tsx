import { Suspense } from "react";
import type { Metadata } from "next";
import { Inter } from "next/font/google";
import localFont from "next/font/local";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";
import { NavigationProgressBar } from "@/components/layout/NavigationProgressBar";
import { isRtlLocale, resolveUiLocale } from "@/i18n/config";
import Providers from "./providers";
import "./globals.css";

const inter = Inter({
  variable: "--font-sans",
  subsets: ["latin"],
});

const lufga = localFont({
  src: [
    {
      path: "../../public/fonts/LufgaRegular.ttf",
      weight: "400",
      style: "normal",
    },
    {
      path: "../../public/fonts/LufgaMedium.ttf",
      weight: "500",
      style: "normal",
    },
    {
      path: "../../public/fonts/LufgaBold.ttf",
      weight: "700",
      style: "normal",
    },
    {
      path: "../../public/fonts/LufgaExtraBold.ttf",
      weight: "800",
      style: "normal",
    },
  ],
  variable: "--font-lufga",
  display: "swap",
});

export const metadata: Metadata = {
  title: "avtive",
  description: "Collect and share your business info at every event.",
  icons: {
    icon: [
      { url: "/launching/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon.png", type: "image/png" },
    ],
    shortcut: "/favicon.png",
    apple: "/favicon.png",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const rawLocale = await getLocale();
  const locale = resolveUiLocale(rawLocale);
  const messages = await getMessages();
  const textDir = isRtlLocale(locale) ? "rtl" : "ltr";

  return (
    <html
      lang={locale}
      dir="ltr"
      data-text-dir={textDir}
      className={`${inter.variable} ${lufga.variable} min-h-full antialiased`}
      suppressHydrationWarning
    >
      <body
        className="flex min-h-dvh flex-col overflow-x-clip bg-background text-foreground"
        suppressHydrationWarning
      >
        <NextIntlClientProvider locale={locale} messages={messages}>
          <Suspense fallback={null}>
            <NavigationProgressBar />
          </Suspense>
          <Providers>{children}</Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
