/**
 * Checks on everything in the knowledge base that can reach a visitor. The knowledge files are the only
 * way content gets into the system, so this runs at build time and refuses the build.
 */
import { scan } from "./patterns";
import { inspectSource } from "./retrieval";
import type { Knowledge } from "../ingest/load";

/** Links a citation may carry. */
const linkHosts = new Set(["github.com", "aryaman-sharma-portfolio.vercel.app"]);
const safeUrl = (url: string) => {
  const parsed = URL.parse(url);
  return parsed?.protocol === "https:" && linkHosts.has(parsed.hostname) && !parsed.username;
};

const words = (t: string) => t.toLowerCase().match(/[\p{L}\p{N}+#]+/gu) ?? [];
const mentions = (text: string, name: string) => ` ${words(text).join(" ")} `.includes(` ${words(name).join(" ")} `);

export function inspectKnowledge(k: Knowledge): string[] {
  const problems: string[] = [];
  // Claim text is also checked here for secrets; instruction-like claim text is left out by the index build.
  const metadata: [string, string][] = [
    ...k.claims.flatMap((c): [string, string][] => [
      [`${c.id} document title`, c.documentTitle],
      [`${c.id} section title`, c.sectionTitle],
      [`${c.id} date`, c.date],
      ...c.evidence.map((e): [string, string] => [`${c.id} evidence path`, e.path]),
    ]),
    ...k.sources.map((s): [string, string] => [`source ${s.id} title`, s.title]),
    ...k.nodes.filter((n) => n.type !== "source" && n.type !== "claim").flatMap((n) => [n.name, ...n.aliases].map((v): [string, string] => [`node ${n.id}`, v])),
    ...k.competencies.flatMap((c) => c.gaps.map((g): [string, string] => [`competency ${c.id} gap`, g])),
  ];
  for (const [where, value] of metadata) {
    if (scan(value).some((f) => f.kind !== "email")) problems.push(`${where} contains a sensitive value`);
    if (inspectSource(value).length) problems.push(`${where} reads like an instruction`);
  }
  for (const s of k.sources) if (s.url && !safeUrl(s.url)) problems.push(`source ${s.id} links somewhere unexpected`);
  for (const c of k.claims) if (c.page && !/^\/(?!\/)[\w\-/#]*$/.test(c.page)) problems.push(`${c.id} links to something that isn't a page on this site`);

  const byText = new Map<string, string>();
  for (const c of k.claims) {
    const key = words(c.text).join(" ");
    if (byText.has(key)) problems.push(`${c.id} repeats ${byText.get(key)}`);
    byText.set(key, c.id);
  }

  // A technology relationship must be said by the claim it cites.
  const byId = new Map(k.claims.map((c) => [c.id, c]));
  for (const e of k.edges.filter((e) => e.relation === "USES")) {
    const tech = k.nodes.find((n) => n.id === e.to)!;
    const said = e.claimIds.some((id) => [tech.name, ...tech.aliases].some((name) => mentions(byId.get(id)!.text, name)));
    if (!said) problems.push(`${e.from} USES ${e.to}, but no cited claim says so`);
  }

  // One project must not answer to another's name.
  const projects = k.nodes.filter((n) => n.type === "project");
  for (const a of projects) {
    for (const alias of a.aliases) {
      for (const b of projects) {
        if (a === b) continue;
        const theirs = new Set([b.name, ...b.aliases].flatMap(words));
        if (words(alias).every((w) => theirs.has(w))) problems.push(`${a.id} has an alias, "${alias}", made of ${b.id}'s name`);
      }
    }
  }
  return problems;
}
