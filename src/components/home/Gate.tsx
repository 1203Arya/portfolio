"use client";

import { Check, X } from "lucide-react";
import { useState } from "react";
import { useStage } from "../Stage";
import css from "./Home.module.scss";

export function Gate() {
  const { live } = useStage();
  const [answer, setAnswer] = useState<"approve" | "deny" | null>(null);
  const choose = (next: "approve" | "deny") => {
    setAnswer(next);
    live?.deep.answer(next);
  };
  return (
    <div className={css.answers}>
      <p>When a command wants to run, it stops here first. You try.</p>
      <div role="group" aria-label="Answer the request">
        <button type="button" className="button" aria-pressed={answer === "approve"} onClick={() => choose("approve")}>Approve <Check size={18} aria-hidden="true" /></button>
        <button type="button" className="button" aria-pressed={answer === "deny"} onClick={() => choose("deny")}>Deny <X size={18} aria-hidden="true" /></button>
      </div>
      <p role="status" className={css.said}>{answer === "approve" ? "Approved. The command runs." : answer === "deny" ? "Denied. The command doesn't run." : "Only a demonstration. Nothing real is connected."}</p>
    </div>
  );
}
