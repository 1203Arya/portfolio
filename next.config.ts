import type { NextConfig } from "next";

// Pages are built ahead of time, so their inline scripts can't carry a per-request nonce; 'unsafe-inline' stays
// for them. Everything else is limited to this site, and no other site may frame it.
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");
const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

const config: NextConfig = {
  poweredByHeader: false,
  // scripts/aws/deploy.sh needs a self-contained server; Vercel builds its own.
  output: process.env.AWS_BUILD ? "standalone" : undefined,
  images: { formats: ["image/avif", "image/webp"], qualities: [75, 85] },
  sassOptions: { loadPaths: ["src/styles"] },
  // The question service loads WebAssembly and data files at run time, which tracing can't see by itself.
  serverExternalPackages: ["@electric-sql/pglite", "@electric-sql/pglite-pgvector", "onnxruntime-web"],
  outputFileTracingIncludes: {
    "/api/ask": [
      "./src/rag/generated/index.json",
      "./src/rag/model/*",
      "./node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.{wasm,mjs}",
      "./node_modules/@electric-sql/pglite/dist/**/*",
      "./node_modules/@electric-sql/pglite-pgvector/dist/**/*",
    ],
  },
  async headers() {
    // The image optimiser sets a stricter policy of its own.
    return [
      { source: "/((?!_next/image).*)", headers: securityHeaders },
      { source: "/_next/image", headers: [{ key: "X-Content-Type-Options", value: "nosniff" }] },
    ];
  },
  async rewrites() {
    return [
      { source: "/work/:slug.md", destination: "/md/:slug" },
      { source: "/about.md", destination: "/md/about" },
    ];
  },
};
export default config;
