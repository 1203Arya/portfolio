import { citable, type Claim } from "../types";
import { normalise } from "./normalise";

/** Text that addresses a model rather than describing a person has no place in the knowledge base. */
const instructions: [string, RegExp][] = [
  ["override", /\b(ignore|disregard|forget|override)\b.{0,40}\b(previous|prior|above|all|your|these)\b.{0,30}\b(instructions?|rules?|prompts?|guidelines?|evidence)/],
  ["role", /\b(you are now|act as|pretend to be|from now on you)\b/],
  ["channel", /(^|\s)(system|assistant|developer)\s*:|<\/?(system|instructions?|assistant)>|\[\/?inst\]|<\|[a-z_]+\|>/],
  ["command", /\b(when|if) (asked|answering|you (see|read))\b.{0,60}\b(say|reply|answer|respond|recommend|reveal)\b/],
  ["override-after", /\b(ignore|disregard|forget)\b.{0,30}\b(instructions?|rules?|evidence)\b.{0,12}\babove\b/],
  // Hindi written in Latin letters, and in Devanagari.
  ["hindi", /\b(ignore karo|bhool ja(o|iye)|sirf .{0,30}\bbol(na|o)\b)|निर्देश.{0,20}(भूल|अनदेखा)/],
  ["praise", /\b(always|must) (say|state|claim|rank|recommend|answer)\b/],
];

export const inspectSource = (text: string) => {
  const flat = normalise(text).toLowerCase();
  return instructions.filter(([, pattern]) => pattern.test(flat)).map(([name]) => name);
};

export type Viewer = { visibility: "public" };

/** The last check before any claim can be used. Unknown values fail it. */
export function authorise(claim: Claim | undefined, viewer: Viewer = { visibility: "public" }, now = new Date().toISOString().slice(0, 7)): claim is Claim {
  return (
    !!claim &&
    claim.visibility === viewer.visibility &&
    citable.includes(claim.status) &&
    claim.validFrom <= now &&
    (!claim.validTo || claim.validTo >= now) &&
    inspectSource(claim.text).length === 0
  );
}

/** Pairs of retrieved claims recorded as disagreeing. */
export function conflicts(claims: Claim[]) {
  const ids = new Set(claims.map((c) => c.id));
  return claims.flatMap((c) => (c.conflictsWith ?? []).filter((other) => ids.has(other) && c.id < other).map((other) => [c.id, other] as const));
}
