"use client";

import type { Place, ShapeName } from "@/lib/deep/engine";
import { useDeep } from "./Stage";

/** One shape for a whole page, resting behind its opening and loosening into a current below. */
export function PageDeep({ shape, wide, tall, light = 1 }: { shape: ShapeName; wide: Place; tall?: Place; light?: number }) {
  useDeep(() => [
    { shape, start: () => 0, end: () => innerHeight * 0.25, wide: { rise: 0.9, ...wide }, tall: { rise: 0.9, ...wide, ...tall }, waves: shape === "water" ? 1 : 0, light },
    { shape: "current", start: () => innerHeight * 1.3, end: () => 1e6, wide: { size: 1.1, tilt: 0.2, x: 0.3 }, light: 0.13 },
  ]);
  return null;
}
