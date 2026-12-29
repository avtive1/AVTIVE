"use client";

import { useEffect } from "react";

/**
 * Registers Avtive's security-first service worker (`/sw.js`) in production
 * browsers to enable offline caching of visited public digital cards (`/p/*`),
 * static assets, and the honest `/offline.html` fallback.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production") return;

    const register = () => {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .catch(() => {
          // Non-fatal: app continues working normally online if SW registration is blocked
        });
    };

    if (document.readyState === "complete") {
      register();
      return;
    }

    window.addEventListener("load", register, { once: true });
    return () => window.removeEventListener("load", register);
  }, []);

  return null;
}
