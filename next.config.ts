import type { NextConfig } from "next";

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
  serverExternalPackages: ["unpdf", "mammoth", "tesseract.js"],
  outputFileTracingIncludes: {
    "/api/onboarding/resume": [
      "./node_modules/@tesseract.js-data/eng/**/*",
      "./node_modules/tesseract.js/**/*",
      "./node_modules/tesseract.js-core/**/*",
    ],
    "/api/dashboard/card-scan": [
      "./node_modules/@tesseract.js-data/eng/**/*",
      "./node_modules/tesseract.js/**/*",
      "./node_modules/tesseract.js-core/**/*",
    ],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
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

export default nextConfig;
