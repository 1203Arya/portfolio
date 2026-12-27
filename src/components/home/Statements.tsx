"use client";

import { Plus } from "lucide-react";
import { LazyMotion, domAnimation, m } from "motion/react";
import { useState } from "react";
import { statements } from "@/content/site";
import { useStage } from "../Stage";
import css from "./Home.module.scss";

export function Statements() {
  const { motion } = useStage();
  const [open, setOpen] = useState(0);
  return (
    <LazyMotion features={domAnimation} strict>
      <div className={css.statements} data-story-tall="">
        {statements.map((s, i) => (
          <div key={s.say} data-open={open === i || undefined} data-rise="">
            <h3>
              <button type="button" aria-expanded={open === i} aria-controls={`proof-${i}`} onClick={() => setOpen(open === i ? -1 : i)}>{s.say}<Plus size={28} strokeWidth={1.25} aria-hidden="true" /></button>
            </h3>
            <m.div
              id={`proof-${i}`}
              initial={false}
              animate={{ height: open === i ? "auto" : 0, opacity: open === i ? 1 : 0, visibility: open === i ? "visible" : "hidden" }}
              transition={{ duration: motion ? 0.35 : 0, ease: [0.22, 1, 0.36, 1] }}
            >
              <p>{s.proof}</p>
            </m.div>
          </div>
        ))}
      </div>
    </LazyMotion>
  );
}
