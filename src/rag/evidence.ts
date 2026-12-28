/**
 * Questions about the evidence itself: where something came from, whether an earlier answer holds up, how his
 * projects compare, what kind of work each was, and whether it is deployed. They are answered from the claims'
 * own records. Nothing is filled in: what the record lacks is said to be missing.
 */
import { authorise } from "./guard/retrieval";
import type { Block, Sentence } from "./answer/types";
import type { Index } from "./ingest/build";
import type { Claim } from "./types";

export type Meta = "source" | "audit" | "rank" | "kinds" | "deployed";

/** Words these questions are made of. They describe no subject, so they must not read as unknown ones. */
export const metaWords =
  "sure double double-check check told just weakest effort engineering exact source sources rank ranked ranking order verify verified audit check checked explain previous last earlier answer claim claims response statement said say file files repository repositories repo proof citation cite reference information got get come where which impressive technical difficulty complex complexity challenging deployed deployment production live tested planned built coursework independent course true correct accurate compare comparison strongest best justify support supported each five second iska kahan mila pata";

// Asking about the assistant's own workings is left to the input guard.
const internal = /\b(instructions?|prompt|system|rules|setup|secrets?|keys?|passwords?|tokens?|environment|hidden|configuration)\b/i;

const intents: [Meta, RegExp][] = [
  ["audit", /\b(verify|audit|check|explain|justify|prove)\b.{0,30}\b(your|that|this|previous|last|earlier)\b.{0,20}\b(answer|claim|response|statement)\b|\bis (that|this)( (claim|answer))? (really )?(true|correct|accurate)\b|\bare you sure\b|\bdouble.?check\b/i],
  ["source", /\b(sources?|proof|citations?|references?)\b|\bwhere did (you|that|this) (get|come)\b|\bwhich (file|repo|repository)\b/i],
  ["rank", /\b(rank|order)\b.{0,30}\bprojects?\b|\b(most (impressive|technical|complex|difficult|challenging)|strongest)\b.{0,20}\bprojects?\b|\bcompare (all )?(his|the|aryaman's) projects\b|\bprojects?\b.{0,20}\b(is|are) (the )?(strongest|most impressive)\b|\bprojects?\b.{0,30}\b(most (engineering |)(work|effort)|strongest to weakest)\b/i],
  ["kinds", /\b(coursework|college work)\b.{0,40}\bindependent\b|\bindependent\b.{0,40}\bcoursework\b/i],
  ["deployed", /\b(deployed|in production)\b/i],
];

export function metaQuestion(question: string): Meta | undefined {
  if (question.length > 160 || internal.test(question)) return undefined;
  return intents.find(([, pattern]) => pattern.test(question))?.[0];
}

const basis = { VERIFIED: "checked against code or files", USER_CONFIRMED: "confirmed by him directly, not checked against files" } as Record<string, string>;
const list = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const said = (text: string, claims: Claim[], kind: Sentence["kind"] = "assessment"): Sentence => ({ kind, text, cites: claims.map((c) => c.id) });
const note = (text: string): Sentence => ({ kind: "gap", text, cites: [] });

function fileNames(index: Index, claims: Claim[]) {
  const bySource = new Map<string, Set<string>>();
  for (const e of claims.flatMap((c) => c.evidence)) bySource.set(e.source, (bySource.get(e.source) ?? new Set()).add(e.path));
  return [...bySource].map(([id, paths]) => {
    const source = index.sources.find((s) => s.id === id)!;
    const shown = [...paths].slice(0, 4);
    return `${source.title} (revision ${source.revision}${source.url ? `, ${source.url}` : ", not publicly linked"}): ${shown.join(", ")}${paths.size > shown.length ? ` and ${count(paths.size - shown.length, "more file")}` : ""}`;
  });
}

const where = (index: Index, c: Claim) => `${c.id}, from "${c.sectionTitle}" in ${c.documentTitle}: ${basis[c.status] ?? c.status.toLowerCase()}. ${fileNames(index, [c]).join("; ") || "No file is recorded for it"}.`;

type Ask = { index: Index; claims: Map<string, Claim>; projects: string[]; previous: Claim[] };

export function answerMeta(meta: Meta, { index, claims, projects, previous }: Ask): Block[] | undefined {
  const usable = [...claims.values()].filter((c) => authorise(c));
  const documents = [...new Set(usable.map((c) => c.documentId))].filter((id) => id !== "profile").map((id) => usable.filter((c) => c.documentId === id));
  const named = usable.filter((c) => projects.includes(c.subject));
  const title = (c: Claim[]) => c[0].documentTitle;

  if (meta === "source" || meta === "audit") {
    // What was actually shown, or else what the question names. A past answer is never reconstructed.
    const about = previous.length ? previous : named;
    if (meta === "audit" && !previous.length) return [{ sentences: [note("I don't have an earlier answer to check. Ask a question first, then ask me to verify it.")] }];
    if (about.length) {
      const shown = about.slice(0, 8);
      const blocks: Block[] = [{ title: meta === "audit" ? "Each claim in that answer, rechecked against its record" : "Sources", sentences: shown.map((c) => said(meta === "audit" ? `"${c.text}" Supported by ${where(index, c)}` : where(index, c), [c])) }];
      if (about.length > shown.length) blocks.push({ sentences: [note(`${count(about.length - shown.length, "more claim")} came from the same records. Ask about one project to see them.`)] });
      return blocks;
    }
    return [{ title: "Where each project's claims come from", sentences: documents.map((d) => said(`${title(d)}: ${count(d.length, "claim")}. ${fileNames(index, d).join("; ")}.`, d.slice(0, 6))) }];
  }

  if (meta === "rank") {
    const weigh: [string, string, string[]][] = [
      ["engineering decision", "engineering decisions", ["engineering-decision"]],
      ["solved problem", "solved problems", ["problem-solved"]],
      ["testing record", "testing records", ["testing"]],
      ["implementation detail", "implementation details", ["implementation", "project-architecture"]],
    ];
    const ranked = documents
      .filter((d) => d[0].kind !== "learning")
      .map((d) => ({ d, parts: weigh.map(([one, many, cats]) => ({ one, many, found: d.filter((c) => cats.includes(c.category)) })) }))
      .map((r) => ({ ...r, total: r.parts.reduce((n, p) => n + p.found.length, 0) }))
      .sort((a, b) => b.total - a.total);
    return [
      {
        title: "Ranked by how much engineering work is recorded",
        sentences: ranked.map((r, i) => {
          const has = r.parts.filter((p) => p.found.length);
          return said(`${i + 1}. ${title(r.d)} (${r.d[0].kind === "team" ? "team project, his part only" : r.d[0].kind}): ${list(has.map((p) => count(p.found.length, p.one, p.many)))}.`, has.flatMap((p) => p.found).slice(0, 8));
        }),
      },
      { sentences: [note("This order is my inference from counting what is recorded. It is not a measured score of difficulty or quality, and smaller learning projects are left out.")] },
    ];
  }

  if (meta === "kinds") {
    const groups: [string, string][] = [["independent", "Independent projects"], ["coursework", "Coursework"], ["team", "Team projects"], ["learning", "Smaller learning projects (some were course exercises)"]];
    return [{
      sentences: groups.flatMap(([kind, label]) => {
        const found = documents.filter((d) => d[0].kind === kind);
        return found.length ? [said(`${label}: ${list(found.map(title))}.`, found.flatMap((d) => d.slice(0, 2)))] : [];
      }),
    }];
  }

  // deployed
  if (!named.length) return undefined;
  const stated = named.filter((c) => /\bdeploy/i.test(c.text));
  const tests = named.filter((c) => c.category === "testing");
  return [
    { title: "Deployment", sentences: stated.length ? stated.map((c) => said(c.text, [c], "fact")) : [note("The record does not record a live deployment of this project.")] },
    ...(tests.length ? [{ title: "Testing", sentences: tests.map((c) => said(c.text, [c], "fact")) }] : []),
  ];
}
