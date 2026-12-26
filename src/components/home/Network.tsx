"use client";

import { useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import metro from "../../../data/metro.json";
import { stations } from "@/lib/strands/shapes";
import { state } from "@/lib/strands/state";
import { useLive, useStage } from "../Stage";
import css from "./Home.module.scss";

const LIMIT = 0.61; // About 35 degrees each way.
const clamp = (v: number) => Math.max(-LIMIT, Math.min(LIMIT, v));

/** Turn the map by dragging or with the arrow keys, and point at a station for its name. */
export function Network({ children }: { children: ReactNode }) {
  const { live } = useStage();
  const box = useRef<HTMLDivElement>(null);
  const tag = useRef<HTMLParagraphElement>(null);
  const drag = useRef<{ x: number; turn: number } | null>(null);
  const goal = useRef(0);

  useLive(() => () => {
    state.turn = 0;
  });

  const turn = (to: number, duration = 0.5) => {
    goal.current = clamp(to);
    box.current?.setAttribute("aria-valuenow", String(Math.round((goal.current * 180) / Math.PI)));
    live?.gsap.to(state, { turn: goal.current, duration, overwrite: true });
  };
  const name = (e: PointerEvent) => {
    const found = live?.strands.nearest("metro", stations, e.clientX, e.clientY);
    const el = tag.current!;
    el.hidden = !found;
    if (!found) return;
    const r = box.current!.getBoundingClientRect();
    el.textContent = `${found.name}, ${found.line}`;
    el.style.transform = `translate(${Math.max(0, Math.min(r.width - 260, found.x - r.left + 14))}px, ${found.y - r.top - 44}px)`;
  };
  const keys = (e: KeyboardEvent) => {
    const step = e.key === "ArrowLeft" ? -0.15 : e.key === "ArrowRight" ? 0.15 : 0;
    if (!step) return;
    e.preventDefault();
    turn(goal.current + step);
  };

  return (
    <div className={css.metroStage} data-stage="">
      {children}
      <div
        ref={box}
        className={css.turn}
        role="slider"
        tabIndex={0}
        aria-label="Turn the metro map"
        aria-valuemin={-35}
        aria-valuemax={35}
        aria-valuenow={0}
        aria-describedby="metro-help"
        onKeyDown={keys}
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, turn: state.turn };
          e.currentTarget.setPointerCapture(e.pointerId);
          if (e.pointerType !== "mouse") name(e);
        }}
        onPointerMove={(e) => {
          if (drag.current) turn(drag.current.turn + (e.clientX - drag.current.x) / 420, 0.25);
          else name(e);
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onPointerLeave={() => (tag.current!.hidden = true)}
      />
      <p ref={tag} className={css.tag} hidden aria-hidden="true" />
      <p id="metro-help" className={css.help} data-quiet="">Drag or use the arrow keys to turn it. Point at a station for its name.</p>
      <details className={css.lines}>
        <summary>All 12 lines</summary>
        <ul>
          {metro.map((l) => (
            <li key={l.code}>{l.name}: {l.corridor}, {l.stations.length} station entries</li>
          ))}
        </ul>
        <p>Drawn from the project&apos;s own approximate map data, smoothed for this picture. It isn&apos;t survey data.</p>
      </details>
    </div>
  );
}
