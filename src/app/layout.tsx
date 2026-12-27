import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { Stage } from "@/components/Stage";
import { person, siteUrl } from "@/content/site";
import "@/styles/globals.scss";
import { name, sans, serif } from "./fonts";

const description = "Aryaman Sharma is a second-year computer science and AI/ML student building databases, simulations and tools. See the work, how it was done and what is unfinished.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: `${person.name}, ${person.title.replace(/^A/, "a")}`, template: `%s, ${person.name}` },
  description,
  authors: [{ name: person.name, url: siteUrl }],
  openGraph: { type: "website", siteName: person.name, locale: "en_IN", images: [{ url: "/og/home-5.jpg", width: 1200, height: 630, alt: "Black and white portrait of Aryaman Sharma sitting in profile, between the two words of the name in large serif letters" }] },
  twitter: { card: "summary_large_image" },
};
export const viewport: Viewport = { themeColor: "#030303", width: "device-width", initialScale: 1 };

// Runs before the first paint, so the page never starts in the wrong mode.
const boot = `try{var d=document.documentElement,m=localStorage.getItem("motion");d.dataset.motion=m||(matchMedia("(prefers-reduced-motion: reduce)").matches||!window.WebGL2RenderingContext?"off":"on")}catch(e){d.dataset.motion="off"}`;

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${serif.variable} ${name.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: boot }} />
      </head>
      <body>
        <a className="sr skip" href="#main">Skip to the content</a>
        <Stage>
          <Header />
          {children}
          <Footer />
        </Stage>
      </body>
    </html>
  );
}
