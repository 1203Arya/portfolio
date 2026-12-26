"use client";

import { useStage } from "./Stage";
import css from "./MotionSwitch.module.scss";

export function MotionSwitch() {
  const { motion, setMotion } = useStage();
  return (
    <button type="button" className={css.switch} onClick={() => setMotion(!motion)}>
      Motion: {motion ? "on" : "off"}
    </button>
  );
}
