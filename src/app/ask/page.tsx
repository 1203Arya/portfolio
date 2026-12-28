import type { Metadata } from "next";
import { Ask } from "@/components/ask/Ask";
import { PageDeep } from "@/components/PageDeep";
import { person } from "@/content/site";

const description = "Ask about Aryaman's projects, skills and the roles he is aiming at, and check the evidence behind every answer.";
export const metadata: Metadata = { title: "Have a question about me?", description, alternates: { canonical: "/ask" }, openGraph: { type: "website", url: "/ask", title: "Have a question about me?", description } };

export default function Page() {
  return (
    <main id="main">
      <PageDeep shape="knot" wide={{ x: 0.72, y: 0.34, size: 0.66, spin: 0.12, tilt: 0.3 }} tall={{ x: 0.74, y: 0.74, size: 0.27 }} light={0.28} />
      <Ask email={person.email} translated={!!process.env.AZURE_TRANSLATOR_KEY} />
    </main>
  );
}
