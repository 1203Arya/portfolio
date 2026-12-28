export type Entry = { stage: "input" | "scope" | "retrieval" | "verification" | "output" | "rate" | "service"; verdict: string; rule?: string; ms?: number; length?: number };
export type Log = (entry: Entry) => void;

/** Verdicts only. Questions, answers, addresses and matched values are never passed in. */
export const consoleLog: Log = (e) => {
  if (process.env.RAG_LOG !== "off") console.info(JSON.stringify({ guard: e.stage, verdict: e.verdict, rule: e.rule, ms: e.ms, length: e.length }));
};
