"use client";

import { Pause, Play } from "lucide-react";
import { useStage } from "./Stage";
import css from "./MotionSwitch.module.scss";

export function MotionSwitch({ boxed }: { boxed?: boolean }) {
  const { motion, setMotion } = useStage();
  return (
    <button type="button" className={boxed ? css.boxed : css.switch} onClick={() => setMotion(!motion)}>
      {boxed && (motion ? <Pause size={13} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />)}
      Motion: {motion ? "on" : "off"}
    </button>
  );
}
