import type { Metadata } from "next";
import { Go } from "@/components/Go";
import { PageDeep } from "@/components/PageDeep";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main id="main" className="lost">
      <PageDeep shape="knot" wide={{ x: 0.35, y: 0.2, size: 1.15, spin: 0.15, tilt: 0.3 }} tall={{ x: 0, y: 0.3, size: 0.7 }} />
      <h1 tabIndex={-1}>This strand goes nowhere.</h1>
      <p>The page you asked for isn&apos;t here. It may have moved, or the address may have a typo.</p>
      <Go href="/" className="button">Go to the home page</Go>
    </main>
  );
}
