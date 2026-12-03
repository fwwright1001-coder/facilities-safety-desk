import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["pdf-parse"],
  // The PDF library loads @napi-rs/canvas with a dynamic require that file
  // tracing cannot see. Without these files, reading a PDF fails on Vercel
  // with "DOMMatrix is not defined".
  outputFileTracingIncludes: {
    "/api/sources/upload": [
      "./node_modules/@napi-rs/canvas*/**/*",
      "./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs",
      "./node_modules/pdf-parse/dist/worker/**/*",
    ],
  },
  // No "X-Powered-By: Next.js" header.
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Cache-Control", value: "no-store" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "same-origin" },
          // A browser that reached the site over HTTPS keeps to HTTPS for two years. The same
          // value the host already sends for this site, so the header never gets shorter there.
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
          // The app uses no camera, microphone or location.
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          // Only the parts that cannot break a page. No rule for scripts or styles:
          // the framework writes small scripts into each page, and a rule without a
          // per-request key for them would stop the app.
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
          },
        ],
      },
    ];
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
