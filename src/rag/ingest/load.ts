import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { statuses, type Claim, type Evidence, type GraphEdge, type GraphNode, type Source, type Status } from "../types";
import { scan } from "../guard/patterns";
import { inspectKnowledge } from "../guard/content";
import { unapproved } from "./approval";

export type Level = "demonstrated" | "working" | "academic" | "learning";
export type Competency = { id: string; name: string; aliases: string[]; evidence: { claim: string; level: Level }[]; gaps: string[] };
export type Role = { id: string; name: string; aliases: string[]; core: string[]; supporting: string[] };
export type Knowledge = {
  sources: Source[];
  claims: Claim[];
  nodes: GraphNode[];
  edges: GraphEdge[];
  competencies: Competency[];
  roles: Role[];
};

type ClaimFile = {
  document: { id: string; title: string; subject: string; kind: Claim["kind"]; date: string; page: string };
  defaults: Partial<Claim> & { source: string };
  sections: { id: string; title: string; subject?: string; claims: (Partial<Claim> & { id: string; text: string; category: string; evidence: (Partial<Evidence> & { path: string })[] })[] }[];
};

const json = async <T>(file: string) => JSON.parse(await readFile(file, "utf8")) as T;
const fail = (message: string): never => {
  throw new Error(`Knowledge base: ${message}`);
};

export async function loadKnowledge(root = process.cwd()): Promise<Knowledge> {
  const at = (...parts: string[]) => path.join(root, "knowledge", ...parts);
  const changed = await unapproved(root);
  if (changed.length) fail(`${changed.join(", ")} changed since last approved. Read the diff, then run npm run rag:approve`);
  const { sources } = await json<{ sources: Source[] }>(at("sources.json"));
  const sourceIds = new Set(sources.map((s) => s.id));
  const claims: Claim[] = [];
  for (const name of (await readdir(at("claims"))).filter((f) => f.endsWith(".json")).sort()) {
    const file = await json<ClaimFile>(at("claims", name));
    const { source: defaultSource, ...defaults } = file.defaults;
    for (const section of file.sections) {
      for (const raw of section.claims) {
        const claim = {
          ...defaults,
          ...raw,
          evidence: raw.evidence.map((e) => ({ ...e, source: e.source ?? defaultSource })),
          documentId: file.document.id,
          documentTitle: file.document.title,
          sectionId: `${file.document.id}/${section.id}`,
          sectionTitle: section.title,
          subject: section.subject ?? file.document.subject,
          kind: file.document.kind,
          date: file.document.date,
          page: file.document.page,
        } as Claim;
        if (!claim.text?.trim()) fail(`${claim.id} has no text`);
        if (!statuses.includes(claim.status)) fail(`${claim.id} has an unknown status`);
        if (claim.visibility !== "public" && claim.visibility !== "private") fail(`${claim.id} has no visibility`);
        for (const field of ["collected", "updated", "confidence", "validFrom", "category"] as const) if (!claim[field]) fail(`${claim.id} lacks ${field}`);
        if (!claim.evidence.length) fail(`${claim.id} has no evidence`);
        for (const e of claim.evidence) if (!sourceIds.has(e.source)) fail(`${claim.id} cites unknown source ${e.source}`);
        const secrets = scan(claim.text).filter((f) => f.kind !== "email");
        if (claim.visibility === "public" && secrets.length) fail(`${claim.id} contains ${secrets[0].kind}`);
        claims.push(claim);
      }
    }
  }
  const ids = new Set<string>();
  for (const c of claims) {
    if (ids.has(c.id)) fail(`duplicate claim ${c.id}`);
    ids.add(c.id);
  }

  const graph = await json<{ nodes: GraphNode[]; edges: [string, GraphEdge["relation"], string, string[], string, string?][] }>(at("graph.json"));
  const { competencies, roles } = await json<{ competencies: Competency[]; roles: Role[] }>(at("roles.json"));
  const nodes = [...graph.nodes];
  const edges: GraphEdge[] = graph.edges.map(([from, relation, to, claimIds, validFrom, validTo]) => ({ from, relation, to, claimIds, validFrom, validTo }));
  const byId = new Map(claims.map((c) => [c.id, c]));
  const claim = (id: string) => byId.get(id) ?? fail(`unknown claim ${id}`);

  for (const c of competencies) {
    nodes.push({ id: `competency:${c.id}`, type: "competency", name: c.name, aliases: c.aliases });
    // Project DEMONSTRATES competency, derived from the claim's own subject so it cannot drift from the evidence.
    const bySubject = new Map<string, string[]>();
    for (const e of c.evidence) {
      const { subject } = claim(e.claim);
      if (e.level !== "learning") bySubject.set(subject, [...(bySubject.get(subject) ?? []), e.claim]);
    }
    for (const [subject, claimIds] of bySubject) {
      edges.push({ from: subject, relation: "DEMONSTRATES", to: `competency:${c.id}`, claimIds, validFrom: claim(claimIds[0]).validFrom });
    }
  }
  for (const r of roles) {
    nodes.push({ id: `role:${r.id}`, type: "role", name: r.name, aliases: r.aliases });
    for (const id of [...r.core, ...r.supporting]) {
      const c = competencies.find((x) => x.id === id) ?? fail(`role ${r.id} names unknown competency ${id}`);
      // A competency with no evidence has no relationship to state; it shows up as a gap instead.
      if (c.evidence.length) edges.push({ from: `competency:${id}`, relation: "RELEVANT_TO", to: `role:${r.id}`, claimIds: c.evidence.map((e) => e.claim), validFrom: "2025-09" });
    }
  }
  // Technology SUPPORTS competency where a single claim backs both.
  for (const c of competencies) {
    const evidence = new Set(c.evidence.map((e) => e.claim));
    for (const tech of nodes.filter((n) => n.type === "technology")) {
      const shared = edges.filter((e) => e.relation === "USES" && e.to === tech.id).flatMap((e) => e.claimIds).filter((id) => evidence.has(id));
      if (shared.length) edges.push({ from: tech.id, relation: "SUPPORTS", to: `competency:${c.id}`, claimIds: [...new Set(shared)], validFrom: claim(shared[0]).validFrom });
    }
  }
  for (const s of sources) nodes.push({ id: `source:${s.id}`, type: "source", name: s.title, aliases: [] });
  for (const c of claims) {
    nodes.push({ id: `claim:${c.id}`, type: "claim", name: c.id, aliases: [] });
    for (const source of new Set(c.evidence.map((e) => e.source))) {
      edges.push({ from: `claim:${c.id}`, relation: "SUPPORTED_BY", to: `source:${source}`, claimIds: [c.id], validFrom: c.validFrom });
      if (c.status === "VERIFIED" && sources.find((s) => s.id === source)?.type === "repository") {
        edges.push({ from: `claim:${c.id}`, relation: "VERIFIED_BY", to: `source:${source}`, claimIds: [c.id], validFrom: c.validFrom });
      }
    }
  }
  const nodeIds = new Set(nodes.map((n) => n.id));
  for (const e of edges) {
    if (!nodeIds.has(e.from) || !nodeIds.has(e.to)) fail(`edge ${e.from} ${e.relation} ${e.to} names an unknown node`);
    if (!e.claimIds.length) fail(`edge ${e.from} ${e.relation} ${e.to} has no evidence`);
    e.claimIds.forEach(claim);
  }
  const knowledge = { sources, claims, nodes, edges, competencies, roles };
  const problems = inspectKnowledge(knowledge);
  if (problems.length) fail(problems.slice(0, 5).join("; "));
  return knowledge;
}

export type Check = { claimId: string; path: string; source: string; result: "found" | "missing" | "unchecked" };

/**
 * Looks for each evidence string in the file it names. `directories` maps a source id to a checkout.
 * Sources without a checkout (and notes of local runs) are reported as unchecked, never as found.
 */
export async function checkEvidence(claims: Claim[], directories: Record<string, string>): Promise<Check[]> {
  const out: Check[] = [];
  for (const claim of claims) {
    for (const e of claim.evidence) {
      const base = directories[e.source];
      let result: Check["result"] = "unchecked";
      if (base && e.contains !== undefined && (await stat(base).catch(() => null))) {
        const file = path.resolve(base, e.path);
        const content = file.startsWith(path.resolve(base) + path.sep) ? await readFile(file, "utf8").catch(() => null) : null;
        result = content !== null && content.includes(e.contains) ? "found" : "missing";
      }
      out.push({ claimId: claim.id, path: e.path, source: e.source, result });
    }
  }
  return out;
}

/** Missing evidence takes a claim out of use. Nothing is ever upgraded here. */
export function demote(claims: Claim[], checks: Check[]): Claim[] {
  const broken = new Set(checks.filter((c) => c.result === "missing").map((c) => c.claimId));
  return claims.map((c) => (broken.has(c.id) ? { ...c, status: "UNVERIFIED" as Status } : c));
}
