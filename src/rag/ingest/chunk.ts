import type { Claim, Config, Parent, Passage } from "../types";

export type Count = (text: string) => number;
export type Chunking = Config["chunking"];
/** Passage size limit. Well under the embedding model's 256-token window, leaving room for context. */
export const MAX_TOKENS = 96;
const FIXED_CHARS = 320;
const FIXED_OVERLAP = 60;

const byDocument = (claims: Claim[]) => {
  const groups = new Map<string, Claim[]>();
  for (const c of claims) groups.set(c.documentId, [...(groups.get(c.documentId) ?? []), c]);
  return [...groups.values()];
};

/** Prefix describing where a passage comes from (contextual retrieval). Built from metadata, so it cannot invent. */
export function context(claim: Claim) {
  const kind = { profile: "profile", independent: "independent project", coursework: "coursework", team: "team project", learning: "smaller and learning work" }[claim.kind];
  return `Aryaman Sharma. ${claim.documentTitle}, ${kind}, ${claim.date}. ${claim.sectionTitle}.`;
}

export const parentsOf = (claims: Claim[]): Parent[] => {
  const parents = new Map<string, Parent>();
  for (const c of claims) {
    const p = parents.get(c.sectionId) ?? { id: c.sectionId, documentId: c.documentId, title: `${c.documentTitle}: ${c.sectionTitle}`, subject: c.subject, claimIds: [] };
    p.claimIds.push(c.id);
    parents.set(c.sectionId, p);
  }
  return [...parents.values()];
};

const passage = (id: string, claims: Claim[], text: string): Passage => ({
  id,
  documentId: claims[0].documentId,
  parentId: claims[0].sectionId,
  claimIds: claims.map((c) => c.id),
  text,
  indexText: text,
});

/** Baseline: character windows that ignore headings and sentences. */
function fixed(claims: Claim[]): Passage[] {
  return byDocument(claims).flatMap((doc) => {
    let text = "";
    const spans = doc.map((claim) => {
      const start = text.length;
      text += claim.text + " ";
      return { claim, start, end: text.length - 1 };
    });
    const out: Passage[] = [];
    for (let start = 0; start < text.length; start += FIXED_CHARS - FIXED_OVERLAP) {
      const end = Math.min(start + FIXED_CHARS, text.length);
      // A window counts for a claim only if it holds at least half of it.
      const inside = spans.filter((s) => Math.min(end, s.end) - Math.max(start, s.start) >= (s.end - s.start) / 2).map((s) => s.claim);
      if (inside.length) out.push(passage(`${doc[0].documentId}#f${out.length}`, inside, text.slice(start, end).trim()));
      if (end === text.length) break;
    }
    return out;
  });
}

/** Context-aware: follows document and section boundaries, packs whole claims up to the token limit. */
function structured(claims: Claim[], count: Count): Passage[] {
  return parentsOf(claims).flatMap((parent) => {
    const members = parent.claimIds.map((id) => claims.find((c) => c.id === id)!);
    const groups: Claim[][] = [];
    let group: Claim[] = [];
    for (const claim of members) {
      const size = count([...group, claim].map((c) => c.text).join(" "));
      if (group.length && size > MAX_TOKENS) {
        groups.push(group);
        group = [];
      }
      group.push(claim);
    }
    if (group.length) groups.push(group);
    return groups.map((g, i) => passage(`${parent.id}#s${i}`, g, g.map((c) => c.text).join(" ")));
  });
}

export function chunk(claims: Claim[], chunking: Chunking, count: Count): Passage[] {
  if (chunking === "fixed") return fixed(claims);
  if (chunking === "structured") return structured(claims, count);
  return claims.map((c) => passage(c.id, [c], c.text));
}
