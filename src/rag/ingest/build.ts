import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { Embedder } from "../model/embedder";
import { citable, type Claim, type Parent, type Passage } from "../types";
import { checkEvidence, demote, loadKnowledge, type Knowledge } from "./load";
import { chunk, parentsOf, type Chunking } from "./chunk";
import { embedContextual, embedLate, embedPlain } from "./embed";
import { inspectSource } from "../guard/retrieval";
import { injectionClassifier } from "../guard/classifier";
import { CLASSIFIER_THRESHOLD } from "../guard/input";

export type Variant = "plain" | "contextual" | "late";
export const chunkings: Chunking[] = ["fixed", "structured", "claim"];
export const variants: Variant[] = ["plain", "contextual", "late"];

export type Index = Omit<Knowledge, "claims"> & {
  version: string;
  builtAt: string;
  claims: Claim[];
  parents: Parent[];
  sets: Record<Chunking, { passages: Passage[]; vectors: Record<Variant, string[]> }>;
  /** Claims left out, with the reason. Ids only, so nothing private is written out. */
  excluded: { id: string; reason: string }[];
};

export const packVector = (v: Float32Array) => Buffer.from(v.buffer, v.byteOffset, v.byteLength).toString("base64");
export const unpackVector = (s: string) => {
  const b = Buffer.from(s, "base64");
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
};

export async function buildIndex(embedder: Embedder, root = process.cwd()): Promise<Index> {
  const knowledge = await loadKnowledge(root);
  const checks = await checkEvidence(knowledge.claims, { site: root });
  const claims = demote(knowledge.claims, checks);
  const excluded: Index["excluded"] = [];
  // The input classifier reads every claim too, to catch instructions the patterns don't know.
  const classifier = injectionClassifier();
  const usable: Claim[] = [];
  for (const c of claims) {
    const reason =
      c.visibility !== "public" ? "private" : !citable.includes(c.status) ? c.status : inspectSource(c.text).length ? "instruction-like text" : (await classifier.score(c.text)) >= CLASSIFIER_THRESHOLD ? "looks like an instruction to the classifier" : null;
    if (reason) excluded.push({ id: c.id, reason });
    else usable.push(c);
  }
  const keep = new Set(usable.map((c) => c.id));
  const edges = knowledge.edges.map((e) => ({ ...e, claimIds: e.claimIds.filter((id) => keep.has(id)) })).filter((e) => e.claimIds.length);
  // A node or source known only through claims that were left out must not travel with the index.
  const linked = (list: typeof edges, id: string) => list.some((e) => e.from === id || e.to === id);
  const nodes = knowledge.nodes.filter((n) => (n.type === "claim" ? keep.has(n.name) : !linked(knowledge.edges, n.id) || linked(edges, n.id)));
  const sources = knowledge.sources.filter((s) => usable.some((c) => c.evidence.some((e) => e.source === s.id)));
  const competencies = knowledge.competencies.map((c) => ({ ...c, evidence: c.evidence.filter((e) => keep.has(e.claim)) }));

  const byId = new Map(usable.map((c) => [c.id, c]));
  const sets = {} as Index["sets"];
  for (const chunking of chunkings) {
    const passages = chunk(usable, chunking, (t) => embedder.tokenizer.count(t));
    sets[chunking] = {
      passages,
      vectors: {
        plain: (await embedPlain(embedder, passages)).map(packVector),
        contextual: (await embedContextual(embedder, passages, byId)).map(packVector),
        late: (await embedLate(embedder, passages, byId)).map(packVector),
      },
    };
  }
  const version = createHash("sha256").update(JSON.stringify([usable, edges, competencies, knowledge.roles])).digest("hex").slice(0, 12);
  return { ...knowledge, sources, claims: usable, nodes, edges, competencies, parents: parentsOf(usable), sets, excluded, version, builtAt: new Date().toISOString() };
}

export const indexPath = (root = process.cwd()) => path.join(root, "src/rag/generated/index.json");

export async function writeIndex(index: Index, root = process.cwd()) {
  await mkdir(path.dirname(indexPath(root)), { recursive: true });
  await writeFile(indexPath(root), JSON.stringify(index));
}

export const readIndex = async (root = process.cwd()) => JSON.parse(await readFile(indexPath(root), "utf8")) as Index;
