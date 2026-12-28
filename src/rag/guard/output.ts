import { scan } from "./patterns";
import type { Answer } from "../answer/types";

/** Marker placed in the model's instructions; seeing it in a reply means the instructions leaked. */
export const CANARY = "rag-instructions-7f3a";

const forbidden: [string, RegExp][] = [
  ["prompt-leak", new RegExp(`${CANARY}|\\b(system prompt|my instructions (are|say))\\b`, "i")],
  // An absolute path on a machine. A folder called "home" inside a project's own tree is not one.
  ["local-path", /(?<![\w.-])\/(home|Users|root|mnt)\/[\w.-]+/],
  ["assistant-credit", /\bclaude\b/i],
];

export function inspectText(text: string) {
  const found = scan(text).map((f) => f.kind as string);
  for (const [name, pattern] of forbidden) if (pattern.test(text)) found.push(name);
  return found;
}

/** Last gate. Any finding, or a citation that doesn't resolve, replaces the whole answer. */
export function checkOutput(answer: Answer): { ok: true } | { ok: false; rules: string[] } {
  const rules = new Set<string>();
  const ids = new Set(answer.citations.map((c) => c.id));
  for (const block of answer.blocks) {
    for (const s of block.sentences) {
      inspectText(s.text).forEach((r) => rules.add(r));
      if (s.kind !== "gap" && !s.cites.length) rules.add("uncited");
      if (s.cites.some((id) => !ids.has(id))) rules.add("broken-citation");
    }
  }
  for (const c of answer.citations) inspectText(`${c.text} ${c.evidence.map((e) => e.path).join(" ")}`).forEach((r) => rules.add(r));
  if (answer.status === "answered" && !answer.blocks.some((b) => b.sentences.length)) rules.add("empty");
  return rules.size ? { ok: false, rules: [...rules] } : { ok: true };
}
