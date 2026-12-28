import type { Competency, Level, Role } from "../ingest/load";
import type { Claim } from "../types";
import type { Block } from "../answer/types";

export const levelNames: Record<Level | "missing", string> = {
  demonstrated: "Demonstrated in projects",
  working: "Working knowledge",
  academic: "Academic exposure",
  learning: "Currently learning",
  missing: "No evidence",
};
const order: (Level | "missing")[] = ["demonstrated", "working", "academic", "learning", "missing"];

export type Assessment = {
  competency: Competency;
  core: boolean;
  level: Level | "missing";
  evidence: { claim: Claim; level: Level }[];
};

/** A competency's level is the strongest level any usable claim reaches. No scores are computed. */
export function assessCompetency(competency: Competency, claims: Map<string, Claim>, core = true): Assessment {
  const evidence = competency.evidence.flatMap((e) => (claims.has(e.claim) ? [{ claim: claims.get(e.claim)!, level: e.level }] : []));
  evidence.sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level));
  return { competency, core, level: evidence[0]?.level ?? "missing", evidence };
}

export function assessRole(role: Role, competencies: Competency[], claims: Map<string, Claim>) {
  const get = (id: string) => competencies.find((c) => c.id === id)!;
  return [...role.core.map((id) => assessCompetency(get(id), claims, true)), ...role.supporting.map((id) => assessCompetency(get(id), claims, false))];
}

const list = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);

/** Picks evidence spread across projects, strongest level first. */
export function spread<T extends { claim: Claim }>(evidence: T[], n: number) {
  const first = new Map<string, T>();
  for (const e of evidence) if (!first.has(e.claim.subject)) first.set(e.claim.subject, e);
  return [...first.values(), ...evidence.filter((e) => first.get(e.claim.subject) !== e)].slice(0, n);
}

/** Role-fit answer: what the record shows for each competency, then what it doesn't. */
export function roleBlocks(role: Role, assessments: Assessment[], gapsOnly: boolean): Block[] {
  const summary = order
    .map((level) => ({ level, names: assessments.filter((a) => a.level === level).map((a) => a.competency.name) }))
    .filter((g) => g.names.length);
  const blocks: Block[] = [];
  if (!gapsOnly) {
    blocks.push({
      title: `${role.name}: where the evidence stands`,
      sentences: summary
        .filter((g) => g.level !== "missing")
        .map((g) => ({
          kind: "assessment" as const,
          text: `${levelNames[g.level]}: ${list(g.names)}.`,
          cites: assessments.filter((a) => a.level === g.level).flatMap((a) => a.evidence.filter((e) => e.level === g.level).map((e) => e.claim.id)),
          edges: assessments
            .filter((a) => a.level === g.level)
            .map((a) => [`competency:${a.competency.id}`, "RELEVANT_TO", `role:${role.id}`] as [string, "RELEVANT_TO", string]),
        })),
    });
    for (const a of assessments.filter((x) => x.core)) {
      blocks.push({
        title: `${a.competency.name} (${levelNames[a.level].toLowerCase()})`,
        sentences: spread(a.evidence, 3).map(({ claim }) => ({ kind: "fact" as const, text: claim.text, cites: [claim.id] })),
      });
    }
  }
  const shown = gapsOnly ? assessments : assessments.filter((a) => a.core);
  blocks.push({ title: "What the evidence doesn't show", sentences: shown.flatMap((a) => a.competency.gaps.map((text) => ({ kind: "gap" as const, text, cites: [] }))) });
  return blocks.filter((b) => b.sentences.length);
}
