import type { Metadata } from "next";
import { Home } from "@/components/home/Home";
import { homeData } from "@/content/structured";

export const metadata: Metadata = { alternates: { canonical: "/", types: { "text/markdown": "/about.md" } } };

export default function Page() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(homeData) }} />
      <Home />
    </>
  );
}
