import { DM_Sans, Instrument_Serif } from "next/font/google";

export const sans = DM_Sans({ subsets: ["latin"], variable: "--font-body", display: "swap", fallback: ["system-ui", "sans-serif"] });
export const serif = Instrument_Serif({ subsets: ["latin"], weight: "400", variable: "--font-heading", display: "swap", fallback: ["serif"] });
