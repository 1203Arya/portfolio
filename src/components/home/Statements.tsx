"use client";

import { LazyMotion, domAnimation, m } from "motion/react";
import { useState } from "react";
import { statements } from "@/content/site";
import { state } from "@/lib/strands/state";
import { useStage } from "../Stage";
import css from "./Home.module.scss";

/** One statement is open at a time, and the trace runs along it. */
export function Statements() {
  const { live, motion } = useStage();
  const [open, setOpen] = useState(0);
  const toggle = (i: number) => {
    const next = open === i ? -1 : i;
    setOpen(next);
    Object.assign(state, { open: next });
  };
  return (
    <LazyMotion features={domAnimation} strict>
      <div className={css.statements} data-statements="">
        {statements.map((s, i) => (
          <div key={s.say} data-row="" data-open={open === i || undefined}>
            <h3>
              <button type="button" aria-expanded={open === i} aria-controls={`proof-${i}`} onClick={() => toggle(i)}><span data-quiet="">{s.say}</span></button>
            </h3>
            <m.div
              id={`proof-${i}`}
              className={css.proof}
              initial={false}
              animate={{ height: open === i ? "auto" : 0, visibility: open === i ? "visible" : "hidden" }}
              transition={{ duration: motion ? 0.5 : 0, ease: [0.16, 1, 0.3, 1] }}
              onUpdate={() => live?.strands.reshape("how", 0)}
              onAnimationComplete={() => live?.strands.reshape("how", 0.5)}
            >
              <p data-quiet="">{s.proof}</p>
            </m.div>
          </div>
        ))}
        <div data-row="" />
      </div>
    </LazyMotion>
  );
}
