import { authorise } from "../guard/retrieval";
import { dot, type Embedder } from "../model/embedder";
import { contentTerms, stem } from "../retrieve/reflect";
import type { Claim, GraphEdge, GraphNode } from "../types";
import type { Sentence } from "../answer/types";

export type Verdict = { supported: boolean; reasons: string[] };
export type Ground = {
  claims: Map<string, Claim>;
  nodes: GraphNode[];
  edges: GraphEdge[];
  /** Gap statements written and reviewed in the knowledge base. */
  gaps: Set<string>;
  embedder?: Embedder;
};

const numbers = (t: string) => (t.match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(/,/g, ""));
const negated = (t: string) => /\b(no|not|never|none|without|isn'?t|aren'?t|wasn'?t|doesn'?t|don'?t|didn'?t|hasn'?t|haven'?t|can'?t|couldn'?t|won'?t|nothing|neither)\b/i.test(t);
/** Words that raise a claim's strength. Each must be present in the evidence itself. */
const strengthening = /\b(expert(ise)?|senior|professional(ly)?|production(-ready|-grade)?|deployed|led|leads?|architected|mastery|proficient|extensive|advanced|award(ed)?|certified|intern(ship)?|employed|company|client|users|operators?|customers?|teammates?|entirely|solely|alone|automatically|full|complete(ly)?|fully|secure(ly)?)\b/gi;

const clauses = (t: string) => t.split(/(?<=[.!?;])\s+|,\s+|\s+and\s+/);

/** Numbers said together must be found together, in the same order, in one stretch of the evidence. */
function numbersKeptTogether(sentence: string, cited: Claim[]) {
  const inOrder = (want: string[], have: string[]) => {
    let at = 0;
    return want.every((n) => (at = have.indexOf(n, at) + 1) > 0);
  };
  const within = (want: string[], texts: string[]) => texts.some((t) => inOrder(want, numbers(t)));
  const whole = cited.flatMap((c) => c.text.split(/(?<=[.!?])\s+/));
  return clauses(sentence).every((clause) => numbers(clause).length < 2 || within(numbers(clause), cited.flatMap((c) => clauses(c.text)))) && (numbers(sentence).length < 2 || within(numbers(sentence), whole) || numbers(sentence).every((n, i, all) => within(all.slice(i, i + 1), whole)) && clauses(sentence).length > 1);
}

/** A name the evidence only ever mentions to deny something ("isn't affiliated with X") can't be affirmed. */
function affirmsDenied(sentence: string, parts: string[]) {
  if (negated(sentence)) return false;
  return [...sentence.matchAll(/(?<=\s)([A-Z][\p{L}\p{N}]{2,})/gu)].some(([, name]) => {
    const mentioning = parts.filter((p) => p.includes(name));
    return mentioning.length > 0 && mentioning.every(negated);
  });
}

export const thresholds = { overlap: 0.7, similarity: 0.45 };

/** Checks one sentence against the claims it cites. Anything it cannot confirm is unsupported. */
export async function verifySentence(sentence: Sentence, ground: Ground): Promise<Verdict> {
  const reasons: string[] = [];
  const claims = sentence.cites.map((id) => ground.claims.get(id));
  if (sentence.kind === "gap") {
    return ground.gaps.has(sentence.text) ? { supported: true, reasons } : { supported: false, reasons: ["unreviewed gap statement"] };
  }
  if (!sentence.cites.length) return { supported: false, reasons: ["no citation"] };
  if (!claims.every((c) => authorise(c))) return { supported: false, reasons: ["cites a claim that does not exist or may not be used"] };
  const cited = claims as Claim[];

  if (sentence.kind === "graph" || sentence.kind === "assessment") {
    // Structural check: every relationship stated must be an edge, backed by a cited claim.
    if (!sentence.edges?.length) return { supported: false, reasons: ["states a relationship without naming its edges"] };
    for (const [from, relation, to] of sentence.edges) {
      const edge = ground.edges.find((e) => e.from === from && e.relation === relation && e.to === to);
      if (!edge) reasons.push(`no such relationship: ${from} ${relation} ${to}`);
      else if (!edge.claimIds.some((id) => sentence.cites.includes(id))) reasons.push(`relationship ${from} ${relation} ${to} is not cited`);
      for (const id of [from, to]) {
        const node = ground.nodes.find((n) => n.id === id);
        if (node && ["project", "technology", "competency"].includes(node.type) && !sentence.text.toLowerCase().includes(node.name.toLowerCase())) reasons.push(`edge names ${node.name}, the sentence doesn't`);
      }
    }
    // Nothing from the graph may be named beyond the edges listed.
    const listed = new Set(sentence.edges.flatMap(([a, , b]) => [a, b]));
    for (const node of ground.nodes.filter((n) => (n.type === "project" || n.type === "technology") && !listed.has(n.id))) {
      const named = new RegExp(`(^|[^\\p{L}])${node.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\p{L}])`, "iu");
      const insideListed = [...listed].some((id) => ground.nodes.find((n) => n.id === id)?.name.toLowerCase().includes(node.name.toLowerCase()));
      if (named.test(sentence.text) && !insideListed) reasons.push(`names ${node.name} without a relationship for it`);
    }
    return { supported: reasons.length === 0, reasons };
  }

  // A claim quoted word for word needs no further checks.
  if (cited.some((c) => c.text === sentence.text)) return { supported: true, reasons };
  const evidence = cited.map((c) => `${c.documentTitle}. ${c.sectionTitle}. ${c.date}. ${c.text}`).join(" ");
  const lower = evidence.toLowerCase();
  const known = new Set(numbers(evidence));
  for (const n of numbers(sentence.text)) if (!known.has(n)) reasons.push(`number ${n} is not in the cited evidence`);
  for (const word of sentence.text.match(strengthening) ?? []) if (!new RegExp(`\\b${word}\\b`, "i").test(evidence)) reasons.push(`"${word}" overstates the evidence`);
  if (!numbersKeptTogether(sentence.text, cited)) reasons.push("puts numbers together that the evidence keeps apart");
  if (affirmsDenied(sentence.text, cited.flatMap((c) => c.text.split(/(?<=[.!?])\s+/)))) reasons.push("affirms something the evidence only denies");
  // Names: capitalised words after the first, and every project or technology the graph knows.
  for (const [, name] of sentence.text.matchAll(/(?<=[^.!?]\s)([A-Z][\p{L}\p{N}.+#-]*)/gu)) {
    const bare = name.replace(/[.]$/, "").toLowerCase();
    if (!lower.includes(bare)) reasons.push(`name "${name}" is not in the cited evidence`);
  }
  for (const node of ground.nodes.filter((n) => n.type === "technology" || n.type === "project")) {
    if (sentence.text.toLowerCase().includes(node.name.toLowerCase()) && !lower.includes(node.name.toLowerCase())) reasons.push(`${node.name} is not in the cited evidence`);
  }
  const terms = contentTerms(sentence.text);
  const have = new Set(contentTerms(evidence).map(stem));
  const overlap = terms.length ? terms.filter((t) => have.has(stem(t))).length / terms.length : 1;
  if (overlap < thresholds.overlap) reasons.push(`only ${Math.round(overlap * 100)}% of its words are in the cited evidence`);
  // Polarity: the closest cited sentence must agree on whether something is or isn't the case.
  const parts = cited.flatMap((c) => c.text.split(/(?<=[.!?])\s+/));
  const match = (p: string) => {
    const set = new Set(contentTerms(p).map(stem));
    return terms.filter((t) => set.has(stem(t))).length;
  };
  const closest = parts.reduce((best, p) => (match(p) > match(best) ? p : best), parts[0]);
  if (negated(sentence.text) !== negated(closest) && !parts.includes(sentence.text)) reasons.push("disagrees with the evidence about what is or isn't the case");
  if (ground.embedder && !reasons.length && !parts.includes(sentence.text)) {
    const s = await ground.embedder.embed(sentence.text);
    let best = 0;
    for (const p of parts) best = Math.max(best, dot(s, await ground.embedder.embed(p)));
    if (best < thresholds.similarity) reasons.push("does not read like any cited sentence");
  }
  return { supported: reasons.length === 0, reasons };
}

export async function verify(sentences: Sentence[], ground: Ground) {
  const kept: Sentence[] = [];
  const removed: { sentence: Sentence; reasons: string[] }[] = [];
  for (const sentence of sentences) {
    const verdict = await verifySentence(sentence, ground);
    if (verdict.supported) kept.push(sentence);
    else removed.push({ sentence, reasons: verdict.reasons });
  }
  return { kept, removed };
}
