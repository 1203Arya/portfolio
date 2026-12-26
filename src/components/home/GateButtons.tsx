"use client";

import { Check, X } from "lucide-react";
import { useState } from "react";
import { state } from "@/lib/strands/state";
import { useStage } from "../Stage";
import css from "./Home.module.scss";

export function GateButtons() {
  const { live } = useStage();
  const [answer, setAnswer] = useState<"approve" | "deny" | null>(null);
  const choose = (next: "approve" | "deny") => {
    setAnswer(next);
    Object.assign(state, { answer: next });
    live?.strands.reshape("gate-open");
    live?.strands.bring("gate-open");
  };
  return (
    <div className={css.answers} data-answers="">
      <div className={css.choices} role="group" aria-label="Answer the request">
        <button type="button" className="button" aria-pressed={answer === "approve"} onClick={() => choose("approve")}><Check size={18} aria-hidden="true" />Approve</button>
        <button type="button" className="button" aria-pressed={answer === "deny"} onClick={() => choose("deny")}><X size={18} aria-hidden="true" />Deny</button>
      </div>
      <p role="status" data-quiet="">
        {answer === "approve" ? "Approved. The command runs." : answer === "deny" ? "Denied. The command doesn't run." : "Press one, or keep scrolling to see both."}
      </p>
      <p className={css.small} data-quiet="">A demonstration. These buttons aren&apos;t connected to a real assistant.</p>
    </div>
  );
}
