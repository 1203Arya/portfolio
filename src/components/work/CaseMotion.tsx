"use client";

import type { ShapeName } from "@/lib/deep/engine";
import { PageDeep } from "../PageDeep";
import { reveal } from "../reveal";
import { useLive } from "../Stage";

const scenes: Record<string, Omit<Parameters<typeof PageDeep>[0], "shape"> & { shape: ShapeName }> = {
  "property-search-database": { shape: "water", wide: { y: -0.35, size: 1.4, tilt: 0.34 }, tall: { y: 0.12, size: 0.9 } },
  "desktop-control": { shape: "approve", wide: { y: 0.1, x: 0.2, size: 1.2, tilt: 0.1 }, tall: { x: 0, y: 0.35, size: 0.7 } },
  "delhi-metro-digital-twin": { shape: "network", wide: { x: 0.42, y: 0.2, size: 1.3, tilt: 0.7, spin: 0.06 }, tall: { x: 0, y: 0.35, size: 0.75 }, light: 1.3 },
  hppning: { shape: "braid", wide: { y: 0.15, size: 1.25, tilt: 0.2, roll: -0.1 }, tall: { y: 0.35, size: 0.8 } },
};

export function CaseMotion({ slug }: { slug: string }) {
  useLive((live) => reveal(live));
  return <PageDeep {...scenes[slug]} />;
}
