import { DM_Sans, Instrument_Serif } from "next/font/google";
import localFont from "next/font/local";

export const sans = DM_Sans({ subsets: ["latin"], variable: "--font-body", display: "swap", fallback: ["system-ui", "sans-serif"] });
export const serif = Instrument_Serif({ subsets: ["latin"], weight: "400", variable: "--font-heading", display: "swap", fallback: ["serif"] });
// Newsreader's display cut, holding only the letters of the name. Licence: fonts/newsreader-OFL.txt
export const name = localFont({
  src: [
    { path: "./fonts/newsreader-name-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/newsreader-name-italic.woff2", weight: "400", style: "italic" },
  ],
  variable: "--font-name",
  display: "swap",
  fallback: ["Instrument Serif", "serif"],
});
