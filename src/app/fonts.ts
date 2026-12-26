import { Archivo, Newsreader } from "next/font/google";

export const sans = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--sans", display: "swap" });
export const serif = Newsreader({ subsets: ["latin"], axes: ["opsz"], style: ["normal", "italic"], variable: "--serif", display: "swap" });
