import type { NextConfig } from "next";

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
  async rewrites() {
    return [
      { source: "/work/:slug.md", destination: "/md/:slug" },
      { source: "/about.md", destination: "/md/about" },
    ];
  },
};
export default config;
