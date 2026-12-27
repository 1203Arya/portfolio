"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { person } from "@/content/site";

export function CopyEmail() {
  const [said, setSaid] = useState<"" | "Address copied" | "Couldn't copy it. Please select the address instead.">("");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(person.email);
      setSaid("Address copied");
    } catch {
      setSaid("Couldn't copy it. Please select the address instead.");
    }
    setTimeout(() => setSaid(""), 4000);
  };
  const done = said === "Address copied";
  return (
    <>
      <button type="button" className="button" onClick={copy}>
        {done ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
        {done ? said : "Copy the address"}
      </button>
      <span role="status" className={done || !said ? "sr" : undefined}>{said}</span>
    </>
  );
}
