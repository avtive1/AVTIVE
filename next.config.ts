import createNextIntlPlugin from "next-intl/plugin";
import type { NextConfig } from "next";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

type WebpackRule = {
  test?: { test?: (value: string) => boolean };
  exclude?: RegExp;
};

function isSvgRule(rule: unknown): rule is WebpackRule {
  if (typeof rule !== "object" || rule === null || !("test" in rule)) {
    return false;
  }

  const candidate = rule as WebpackRule;
  return (
    typeof candidate.test?.test === "function" &&
    candidate.test.test(".svg") === true
  );
}

const nextConfig: NextConfig = {
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 31536000,
  },
  experimental: {
    optimizePackageImports: [
      "lucide-react",
      "framer-motion",
      "radix-ui",
      "libphonenumber-js",
    ],
  },
  serverExternalPackages: [
    "unpdf",
    "pdfjs-dist",
    "@napi-rs/canvas",
    "mammoth",
    "tesseract.js",
  ],
  outputFileTracingIncludes: {
    "/api/onboarding/resume": [
      "./node_modules/@tesseract.js-data/eng/**/*",
      "./node_modules/tesseract.js/**/*",
      "./node_modules/tesseract.js-core/**/*",
      "./node_modules/pdfjs-dist/package.json",
      "./node_modules/pdfjs-dist/cmaps/**/*",
      "./node_modules/pdfjs-dist/standard_fonts/**/*",
      "./node_modules/pdfjs-dist/wasm/**/*",
    ],
    "/api/dashboard/card-scan": [
      "./node_modules/@tesseract.js-data/eng/**/*",
      "./node_modules/tesseract.js/**/*",
      "./node_modules/tesseract.js-core/**/*",
    ],
  },
  async headers() {
    const isHttpsSite = Boolean(
      process.env.NEXT_PUBLIC_SITE_URL?.trim().startsWith("https://")
    );
    const contentSecurityPolicy = [
      "default-src 'self'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
      "object-src 'none'",
      "form-action 'self' https://*.supabase.co https://accounts.google.com",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://accounts.google.com/gsi/client",
      "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
      "frame-src 'self' https://accounts.google.com/gsi/",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data: https://fonts.gstatic.com",
      "media-src 'self' blob: https://*.supabase.co",
      "worker-src 'self' blob:",
      "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://dns.google https://cloudflare-dns.com https://accounts.google.com/gsi/ https://cdn.jsdelivr.net/npm/@countrystatecity/",
      ...(isHttpsSite ? ["upgrade-insecure-requests"] : []),
    ].join("; ");

    return [
      {
        source: "/(images|hero|animate-icons|launching|betaaccess|howitworks|social)/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: contentSecurityPolicy },
          {
            key: "Cross-Origin-Opener-Policy",
            value: "same-origin-allow-popups",
          },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-DNS-Prefetch-Control", value: "on" },
          {
            key: "Permissions-Policy",
            value: "camera=(self), microphone=(self), geolocation=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
        ],
      },
    ];
  },
  webpack(config) {
    const fileLoaderRule = config.module.rules.find(isSvgRule);

    if (fileLoaderRule) {
      fileLoaderRule.exclude = /\.svg$/i;
    }

    config.module.rules.push({
      test: /\.svg$/i,
      issuer: /\.[jt]sx?$/,
      use: ["@svgr/webpack"],
    });

    return config;
  },
};

export default withNextIntl(nextConfig);
