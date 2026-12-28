import type { PGlite } from "@electric-sql/pglite";
import { dot, type Embedder } from "../model/embedder";
import { unpackVector, type Index, type Variant } from "../ingest/build";
import type { Chunking } from "../ingest/chunk";
import { authorise } from "../guard/retrieval";
import { expand } from "../retrieve/expand";
import { apply, type Adapter } from "../retrieve/finetune";
import { variations } from "../retrieve/multiquery";
import { rerank, type Scorer } from "../retrieve/rerank";
import { dense, fuse, sparse, type Filter } from "../store/vector";
import { edgesFrom, edgesTo, neighbourhood } from "../store/graph";
import type { Claim, Config, GraphNode, Hit, Passage } from "../types";

export type Engine = {
  db: PGlite;
  index: Index;
  embedder: Embedder;
  scorer: Scorer;
  adapter?: Adapter;
  claims: Map<string, Claim>;
};

export type Found = { passage: Passage; hit: Hit; similarity: number; claims: Claim[] };

export type Options = Config & { entities: GraphNode[]; filter?: Filter };

export const variantOf = (c: Pick<Config, "late" | "contextual">): Variant => (c.late ? "late" : c.contextual ? "contextual" : "plain");

const lookup = new WeakMap<Index, Map<string, { passage: Passage; vectors: Record<Variant, Float32Array> }>>();
export function passageOf(index: Index, chunking: Chunking, id: string) {
  let map = lookup.get(index);
  if (!map) {
    map = new Map();
    for (const [name, set] of Object.entries(index.sets)) {
      set.passages.forEach((passage, i) =>
        map!.set(`${name}|${passage.id}`, {
          passage,
          vectors: { plain: unpackVector(set.vectors.plain[i]), contextual: unpackVector(set.vectors.contextual[i]), late: unpackVector(set.vectors.late[i]) },
        }),
      );
    }
    lookup.set(index, map);
  }
  return map.get(`${chunking}|${id}`)!;
}

/** Claims reachable from the named things in the question, most specific first. */
export async function graphClaims(engine: Engine, entities: GraphNode[]): Promise<string[]> {
  const ids: string[] = [];
  const projects = entities.filter((e) => e.type === "project");
  for (const e of entities) {
    if (e.type === "technology") ids.push(...(await edgesTo(engine.db, e.id, ["USES", "LEARNED"])).flatMap((s) => s.claimIds));
    else if (e.type === "competency") ids.push(...(await edgesTo(engine.db, e.id, ["DEMONSTRATES", "SUPPORTS"])).flatMap((s) => s.claimIds));
    else if (e.type === "education") ids.push(...(await edgesTo(engine.db, e.id, ["STUDIED"])).flatMap((s) => s.claimIds));
    else if (e.type === "role") {
      for (const c of await edgesTo(engine.db, e.id, ["RELEVANT_TO"])) ids.push(...c.claimIds);
    } else if (e.type === "project") {
      ids.push(...(await edgesFrom(engine.db, e.id, ["IMPLEMENTED", "SOLVED", "TESTED", "USES"])).flatMap((s) => s.claimIds));
    }
  }
  if (projects.length > 1) ids.push(...(await neighbourhood(engine.db, projects.map((p) => p.id), ["USES", "DEMONSTRATES"], 2)).flatMap((s) => s.claimIds));
  return [...new Set(ids)];
}

/**
 * One retrieval pass with a given set of strategies. Every module can be switched off, which is how
 * the benchmark compares them.
 */
export async function retrieve(engine: Engine, question: string, options: Options): Promise<{ found: Found[]; used: string[] }> {
  const { db, index, embedder } = engine;
  const variant = variantOf(options);
  const used: string[] = [`${options.chunking} chunking`];
  if (options.late) used.push("late chunking");
  else if (options.contextual) used.push("contextual retrieval");

  let query = question;
  if (options.expand) {
    query = expand(question, options.entities, index.competencies, index.roles);
    if (query !== question) used.push("query expansion");
  }
  const queries = options.multiQuery ? variations(query, options.entities) : [query];
  if (queries.length > 1) used.push("multi-query");

  const tuned = options.tuned && engine.adapter;
  if (tuned) used.push("tuned embeddings");
  const wide = Math.max(options.k * 4, 20);
  const search = { chunking: options.chunking, variant, limit: wide, filter: options.filter };
  const rankings: Hit[][] = [];
  const weights: number[] = [];
  const vector = async (text: string) => {
    const v = await embedder.embed(text);
    return tuned ? apply(engine.adapter!, v) : v;
  };
  for (const [i, q] of queries.entries()) {
    const weight = i === 0 ? 1 : 0.6;
    if (options.dense) {
      rankings.push(await dense(db, await vector(q), search));
      weights.push(weight);
    }
    if (options.sparse) {
      rankings.push(await sparse(db, q, search));
      weights.push(weight);
    }
  }
  if (options.dense && options.sparse) used.push("hybrid search");

  const original = await vector(question);
  if (options.graph && options.entities.length) {
    const linked = new Set(await graphClaims(engine, options.entities));
    if (linked.size) {
      const set = index.sets[options.chunking].passages.filter((p) => p.claimIds.some((id) => linked.has(id)));
      const scored = set
        .map((p) => ({ passageId: p.id, score: dot(original, passageOf(index, options.chunking, p.id).vectors[variant]), via: "graph" }))
        .sort((a, b) => b.score - a.score || a.passageId.localeCompare(b.passageId))
        .slice(0, wide);
      rankings.push(scored);
      weights.push(1);
      used.push("knowledge graph");
    }
  }

  let hits = fuse(rankings, options.rerank ? wide : options.k, weights);
  if (options.rerank) {
    hits = (await rerank(engine.scorer, question, hits.slice(0, 20), (id) => passageOf(index, options.chunking, id).passage.text)).slice(0, options.k);
    used.push("re-ranking");
  }

  const found = hits.flatMap((hit) => {
    const { passage, vectors } = passageOf(index, options.chunking, hit.passageId);
    // Retrieval guard: every claim is checked again, whatever the store returned.
    const claims = passage.claimIds.map((id) => engine.claims.get(id));
    if (!claims.every((c) => authorise(c))) return [];
    return [{ passage, hit, similarity: dot(original, vectors[variant]), claims: claims as Claim[] }];
  });
  return { found, used };
}

/** Hierarchical retrieval: the precise passage wins the search, its section supplies the context. */
export function withParents(engine: Engine, found: Found[], limit = 2) {
  const out: Claim[] = [];
  for (const id of [...new Set(found.map((f) => f.passage.parentId))].slice(0, limit)) {
    const parent = engine.index.parents.find((p) => p.id === id);
    out.push(...(parent?.claimIds ?? []).map((c) => engine.claims.get(c)).filter((c) => authorise(c)) as Claim[]);
  }
  return out;
}
