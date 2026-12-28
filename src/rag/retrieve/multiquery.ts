import type { GraphNode } from "../types";

const MAX = 4;
const stripped = (q: string) => q.replace(/^(what|which|how|why|who|where|when|can|could|does|did|has|have|is|are|tell me|explain|describe|show me)\b\s*(is|are|do|does|did|has|have|about)?\s*/i, "").replace(/[?.!]+$/, "");

/** Multi-query: independent searches for the parts of a question. The original always comes first. */
export function variations(question: string, linked: GraphNode[]) {
  const out = [question, stripped(question)];
  for (const part of question.split(/\s*(?:,| and | versus | vs\.? |;)\s+/i)) if (part.split(/\s+/).length >= 2) out.push(stripped(part));
  for (const node of linked.filter((n) => n.type === "project" || n.type === "technology").slice(0, 2)) out.push(`${node.name}: ${stripped(question)}`);
  return [...new Set(out.map((q) => q.trim()).filter(Boolean))].slice(0, MAX);
}
