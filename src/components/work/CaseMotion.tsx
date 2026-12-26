"use client";

import * as shape from "@/lib/strands/shapes";
import { useLive, useStrands } from "../Stage";

type Build = (g: shape.Grid, f: shape.Frame) => shape.Shape;
const drawings: Record<string, { build: Build; wave?: number; flow?: number }> = {
  "property-search-database": { build: (g, f) => shape.bars(g, { ...f, stage: { ...f.stage, x: f.stage.x + 7, w: f.stage.w - 7 } }, "before") },
  "desktop-control": {
    build: (g, f) => shape.gate(g, f, "both", { x: f.stage.x + f.stage.w / 2 - 2, y: f.stage.y + f.stage.h * 0.05, w: 4, h: f.stage.h * 0.9 }),
    wave: 2,
    flow: 0.8,
  },
  "delhi-metro-digital-twin": { build: shape.network, flow: 1 },
  hppning: { build: (g, f) => shape.weave(g, { ...f, stage: { ...f.stage, x: 0, w: f.W } }), wave: 2 },
};

export function CaseMotion({ slug }: { slug: string }) {
  useStrands(() => {
    const anchor = document.querySelector<HTMLElement>("[data-drawing]")!;
    return { frames: [{ key: "drawing", anchor, ...drawings[slug], ...(slug === "delhi-metro-digital-twin" ? { turn: () => 0.35 } : {}) }], stops: () => [{ y: 0, k: 0 }] };
  });

  useLive(({ gsap }) => {
    document.querySelectorAll<HTMLElement>("[data-part]").forEach((el) => {
      gsap.from(el.querySelectorAll(":scope > h2, :scope > p"), { y: 24, autoAlpha: 0, stagger: 0.06, duration: 0.6, scrollTrigger: { trigger: el, start: "top 88%", once: true } });
    });
    document.querySelectorAll<HTMLElement>("[data-shot] > div").forEach((el) => {
      gsap.fromTo(el, { clipPath: "inset(0% 100% 0% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: 0.9, ease: "strand", scrollTrigger: { trigger: el, start: "top 88%", once: true } });
    });
  });
  return null;
}
