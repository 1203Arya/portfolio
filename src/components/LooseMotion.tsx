"use client";

import { loose } from "@/lib/strands/shapes";
import { useStrands } from "./Stage";

export function LooseMotion() {
  useStrands(() => ({
    frames: [{ key: "loose", anchor: document.querySelector<HTMLElement>("[data-drawing]")!, wave: 3, build: loose }],
    stops: () => [{ y: 0, k: 0 }],
  }));
  return null;
}
