import type { Metadata } from "next";
import { Go } from "@/components/Go";
import { LooseMotion } from "@/components/LooseMotion";
import { Still } from "@/components/Still";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main id="main" className="lost">
      <LooseMotion />
      <div className="lost-drawing" data-drawing=""><Still name="loose" /></div>
      <h1 tabIndex={-1}>This strand goes nowhere.</h1>
      <p>The page you asked for isn&apos;t here. It may have moved, or the address may have a typo.</p>
      <Go href="/" className="link ruled">Go to the home page</Go>
    </main>
  );
}
