import { beforeAll, describe, expect, it } from "vitest";
import { retrieve, withParents, passageOf, type Options } from "../../src/rag/agent/retrieve";
import { route } from "../../src/rag/agent/router";
import { baseline, production } from "../../src/rag/config";
import { buildIndex } from "../../src/rag/ingest/build";
import { MAX_TOKENS, chunk, context } from "../../src/rag/ingest/chunk";
import { Embedder, dot } from "../../src/rag/model/embedder";
import { expand } from "../../src/rag/retrieve/expand";
import { apply, train } from "../../src/rag/retrieve/finetune";
import { variations } from "../../src/rag/retrieve/multiquery";
import { trainingPairs } from "../../src/rag/retrieve/pairs";
import { grade } from "../../src/rag/retrieve/reflect";
import { lateInteraction, rerank } from "../../src/rag/retrieve/rerank";
import { createEngine } from "../../src/rag/service";
import { edgesFrom, link, neighbourhood } from "../../src/rag/store/graph";
import { fuse } from "../../src/rag/store/vector";
import type { Engine } from "../../src/rag/agent/retrieve";

let engine: Engine;
let embedder: Embedder;
beforeAll(async () => {
  embedder = await Embedder.load();
  engine = await createEngine(await buildIndex(embedder), embedder);
}, 120_000);

const run = (question: string, change: Partial<Options> = {}) => retrieve(engine, question, { ...baseline, chunking: "claim", contextual: true, entities: link(question, engine.index.nodes), ...change });
const ids = async (q: string, change?: Partial<Options>) => (await run(q, change)).found.flatMap((f) => f.passage.claimIds);

describe("1 re-ranking", () => {
  it("reorders candidates without adding or dropping any", async () => {
    const hits = ["a", "b", "c"].map((passageId, i) => ({ passageId, score: 1 - i / 10, via: "semantic" }));
    const text: Record<string, string> = { a: "The club needs chairs.", b: "An index made the SQL query faster.", c: "He likes films." };
    const out = await rerank(lateInteraction(embedder), "how was the database query made faster", hits, (id) => text[id]);
    expect(out.map((h) => h.passageId).sort()).toEqual(["a", "b", "c"]);
    expect(out[0].passageId).toBe("b");
  });
  it("accepts any scorer, so a cross-encoder can be swapped in", async () => {
    const hits = ["a", "b"].map((passageId) => ({ passageId, score: 1, via: "semantic" }));
    const out = await rerank({ name: "stub", score: async () => [0, 1] }, "q", hits, (id) => id);
    expect(out[0].passageId).toBe("b");
  });
});

describe("2 agentic routing", () => {
  it.each([
    ["Why consider him for a backend developer role?", "role"],
    ["What is missing for a data engineer role?", "gap"],
    ["Which projects use FastAPI?", "relational"],
    ["How does the metro twin work?", "technical"],
    ["Which project is the strongest evidence of database experience?", "comparative"],
    ["Which projects use databases and what technologies do they use?", "multihop"],
    ["Where is Aryaman studying?", "lookup"],
  ])("%s -> %s", (question, expected) => {
    expect(route(question, link(question, engine.index.nodes)).route).toBe(expected);
  });
  it("turns expensive steps on only for some routes", () => {
    const plan = route("Where is Aryaman studying?", []);
    expect(plan.tools).not.toContain("graph");
    expect(plan.multiQuery).toBe(false);
  });
});

describe("3 knowledge graph", () => {
  it("follows relationships that carry claim ids", async () => {
    const uses = await edgesFrom(engine.db, "metro", ["USES"]);
    expect(uses.length).toBeGreaterThan(3);
    for (const edge of uses) expect(edge.claimIds.length).toBeGreaterThan(0);
    expect((await neighbourhood(engine.db, ["metro"], ["USES", "DEMONSTRATES"], 2)).length).toBeGreaterThan(uses.length);
  });
  it("every edge is backed by a claim in the index", () => {
    for (const e of engine.index.edges) expect(e.claimIds.every((id) => engine.claims.has(id)), `${e.from} ${e.relation} ${e.to}`).toBe(true);
  });
  it("adds graph hits to a retrieval", async () => {
    expect((await run("Where has he used PostgreSQL?", { graph: true })).used).toContain("knowledge graph");
  });
});

describe("4 contextual retrieval", () => {
  it("prefixes a passage with metadata that is already recorded", () => {
    const claim = engine.claims.get("MET-031")!;
    expect(context(claim)).toContain("Delhi Metro Digital Twin");
    const p = passageOf(engine.index, "claim", "MET-031");
    expect(dot(p.vectors.plain, p.vectors.contextual)).toBeLessThan(0.999);
    expect(p.passage.text).toBe(claim.text);
  });
});

describe("5 query expansion", () => {
  it("adds other names and keeps the question", () => {
    const q = "database work?";
    const out = expand(q, link(q, engine.index.nodes), engine.index.competencies, engine.index.roles);
    expect(out.startsWith(q)).toBe(true);
    expect(out.length).toBeGreaterThan(q.length);
  });
  it("adds nothing when nothing is recognised", () => {
    expect(expand("zzz", [], engine.index.competencies, engine.index.roles)).toBe("zzz");
  });
});

describe("6 multi-query", () => {
  it("splits a compound question, keeps the original first and stays bounded", () => {
    const q = "What are the metro twin's tests, its backend and its database?";
    const out = variations(q, link(q, engine.index.nodes));
    expect(out[0]).toBe(q);
    expect(out.length).toBeGreaterThan(1);
    expect(out.length).toBeLessThanOrEqual(4);
    expect(new Set(out).size).toBe(out.length);
  });
  it("returns each passage once", async () => {
    const got = await run("metro backend and database and tests", { multiQuery: true });
    expect(new Set(got.found.map((f) => f.passage.id)).size).toBe(got.found.length);
  });
});

describe("7 context-aware chunking", () => {
  it("never crosses a section, stays under the limit and covers every claim", () => {
    const count = (t: string) => embedder.tokenizer.count(t);
    const passages = chunk(engine.index.claims, "structured", count);
    for (const p of passages) {
      expect(new Set(p.claimIds.map((id) => engine.claims.get(id)!.sectionId)).size).toBe(1);
      if (p.claimIds.length > 1) expect(count(p.text)).toBeLessThanOrEqual(MAX_TOKENS);
    }
    expect(passages.flatMap((p) => p.claimIds).sort()).toEqual(engine.index.claims.map((c) => c.id).sort());
  });
});

describe("8 late chunking", () => {
  it("gives a passage a different vector once its neighbours are read with it", () => {
    const set = engine.index.sets.claim;
    const moved = set.passages.filter((p) => {
      const v = passageOf(engine.index, "claim", p.id).vectors;
      return dot(v.plain, v.late) < 0.98;
    });
    expect(moved.length).toBeGreaterThan(set.passages.length / 2);
    expect(set.vectors.late).toHaveLength(set.passages.length);
  });
});

describe("9 hierarchical", () => {
  it("returns the whole section around a precise hit", async () => {
    const { found } = await run("random seed for each train", { k: 1 });
    const context = withParents(engine, found, 1);
    expect(context.length).toBeGreaterThan(1);
    expect(new Set(context.map((c) => c.sectionId))).toEqual(new Set([found[0].passage.parentId]));
  });
});

describe("10 self-reflection", () => {
  it("rejects empty, weak and off-topic evidence", () => {
    expect(grade("database tuning", []).sufficient).toBe(false);
    expect(grade("database tuning", [{ text: "database tuning", similarity: 0.1 }]).sufficient).toBe(false);
    expect(grade("underwater welding certificate", [{ text: "He likes films.", similarity: 0.35 }]).sufficient).toBe(false);
    expect(grade("database tuning", [{ text: "He did database tuning.", similarity: 0.7 }]).sufficient).toBe(true);
  });
  it("treats a broken score as insufficient", () => {
    expect(grade("database", [{ text: "database", similarity: NaN }]).sufficient).toBe(false);
  });
});

describe("11 fine-tuned embeddings", () => {
  it("builds pairs only from claims that exist", () => {
    const pairs = trainingPairs(engine.index.claims, engine.index.nodes, engine.index.edges);
    expect(pairs.length).toBeGreaterThan(30);
    for (const p of pairs) expect(p.claimIds.every((id) => engine.claims.has(id))).toBe(true);
  });
  it("learns to move a question towards its evidence, repeatably", async () => {
    const [q, right, wrong] = await Promise.all(["pg work", "He tuned PostgreSQL indexes.", "He made a film poster."].map((t) => embedder.embed(t)));
    const adapter = train([{ query: q, positives: [0] }], [right, wrong]);
    expect(dot(apply(adapter, q), right)).toBeGreaterThan(dot(q, right));
    expect(train([{ query: q, positives: [0] }], [right, wrong])).toEqual(adapter);
  });
});

describe("hybrid search", () => {
  it("fuses rankings and remembers where each hit came from", () => {
    const out = fuse([[{ passageId: "a", score: 1, via: "semantic" }], [{ passageId: "b", score: 9, via: "keyword" }, { passageId: "a", score: 1, via: "keyword" }]], 5);
    expect(out[0]).toMatchObject({ passageId: "a", via: "semantic+keyword" });
  });
  it("finds an exact term by keyword", async () => {
    expect(await ids("WebSocket", { dense: false, sparse: true })).toContain("MET-012");
  });
  it("applies a metadata filter in the store", async () => {
    const { found } = await run("testing", { filter: { subjects: ["desktop-control"] }, sparse: true });
    expect(found.length).toBeGreaterThan(0);
    for (const c of found.flatMap((f) => f.claims)) expect(c.subject).toBe("desktop-control");
  });
  it("the production setting retrieves the slow-query result", async () => {
    expect(await ids("How did he speed up the slow query?", production)).toContain("PDB-010");
  });
});
