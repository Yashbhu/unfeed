import previewHosts from "./lib/preview-hosts.json" with { type: "json" };
const images = [...new Set(Object.values(previewHosts).flat())]
  .map((h) => "https://" + h)
  .join(" ");
const scripts =
  "default-src 'self'; script-src 'self' 'unsafe-inline'" +
  (process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : "");
const badge =
  " https://api.mindcase.co/badge.js; frame-src https://api.mindcase.co/badge/frame";
const feedbackPolicy =
  "; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'";
export default {
  poweredByHeader: false,
  // Public pages already await the same cached data. Keep tags in <head>
  // for link previews and crawlers that don't execute JavaScript.
  htmlLimitedBots: /.*/,
  serverExternalPackages: [
    "oxigraph",
    "onnxruntime-node",
    "@huggingface/tokenizers",
  ],
  outputFileTracingIncludes: {
    "/picks/card": [
      "./node_modules/geist/dist/fonts/geist-sans/Geist-Black.ttf",
      "./app/icon.svg",
    ],
    "/*": [
      "./node_modules/oxigraph/node_bg.wasm",
      "./.models/*",
      "./node_modules/onnxruntime-node/bin/napi-v6/linux/x64/*",
    ],
  },
  outputFileTracingExcludes:
    process.platform === "linux" && process.arch === "x64"
      ? {
          "/*": [
            "./node_modules/onnxruntime-node/bin/napi-v6/{darwin,win32,linux/arm64}/**/*",
          ],
        }
      : {},
  webpack(config) {
    config.cache = false;
    return config;
  },
  experimental: { cpus: 1 },
  async headers() {
    return [
      ...["/lilita.woff2", "/barlow.woff2"].map((source) => ({
        source,
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      })),
      ...["/api/:path*", "/auth/:path*"].map((source) => ({
        source,
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, nosnippet" },
        ],
      })),
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Content-Security-Policy",
            value:
              scripts +
              badge +
              "; style-src 'self' 'unsafe-inline'; img-src 'self' data: " +
              images +
              "; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'",
          },
        ],
      },
      {
        source: "/feedback/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, nosnippet" },
          { key: "Referrer-Policy", value: "no-referrer" },
          {
            key: "Content-Security-Policy",
            value: scripts + feedbackPolicy,
          },
        ],
      },
      // The public form is part of Unfeed. Keep the private owner inbox
      // isolated from third-party scripts and frames.
      {
        source: "/feedback",
        headers: [
          {
            key: "Content-Security-Policy",
            value: scripts + badge + feedbackPolicy,
          },
        ],
      },
    ];
  },
};
