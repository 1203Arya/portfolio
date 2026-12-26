import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  images: { formats: ["image/avif", "image/webp"], qualities: [75, 85] },
  sassOptions: { loadPaths: ["src/styles"] },
  async rewrites() {
    return [
      { source: "/work/:slug.md", destination: "/md/:slug" },
      { source: "/about.md", destination: "/md/about" },
    ];
  },
};
export default config;
