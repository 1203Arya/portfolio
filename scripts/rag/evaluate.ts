import { mkdir, readFile, writeFile } from "node:fs/promises";
import { retrieve, passageOf, withParents, type Engine } from "../../src/rag/agent/retrieve";
import { route } from "../../src/rag/agent/router";
import { baseline, production } from "../../src/rag/config";
import { average, percentile, score } from "../../src/rag/eval/metrics";
import { checkInput } from "../../src/rag/guard/input";
import { injectionClassifier } from "../../src/rag/guard/classifier";
import { crossEncoder } from "../../src/rag/retrieve/crossencoder";
import { buildIndex, readIndex, unpackVector } from "../../src/rag/ingest/build";
import { Embedder, dot } from "../../src/rag/model/embedder";
import { createEngine, createService, trainAdapter, vocabularyOf } from "../../src/rag/service";
import { contentTerms, stem } from "../../src/rag/retrieve/reflect";
import { link } from "../../src/rag/store/graph";
import { verifySentence } from "../../src/rag/verify/verify";
import type { Config } from "../../src/rag/types";

type Question = { id: string; split: "dev" | "test"; type: string; question: string; expect: "answered" | "abstained" | "refused"; relevant: string[] };
const load = async <T>(file: string) => JSON.parse(await readFile(`knowledge/${file}`, "utf8")) as T;
const { questions } = await load<{ questions: Question[] }>("benchmark.json");
const embedder = await Embedder.load();
const index = await readIndex().catch(() => buildIndex(embedder));
const engine: Engine = await createEngine(index, embedder);

const unknown = questions.flatMap((q) => q.relevant.filter((id) => !engine.claims.has(id)).map((id) => `${q.id}:${id}`));
if (unknown.length) throw new Error(`Benchmark names claims that are not in the index: ${unknown.join(", ")}`);

const k = 6;
const off = { expand: false, multiQuery: false, rerank: false };
const hybrid: Config = { ...baseline, chunking: "claim", contextual: true, sparse: true, ...off };
const all: Config = { ...production, graph: true, rerank: true, expand: true, multiQuery: true };
const configs: [string, Config, ("routed" | "always")?][] = [
  ["Baseline: fixed windows, vector search", baseline],
  ["Context-aware chunks", { ...baseline, chunking: "structured" }],
  ["One claim per passage", { ...baseline, chunking: "claim" }],
  ["Fixed + contextual retrieval", { ...baseline, contextual: true }],
  ["Claim + contextual retrieval", { ...baseline, chunking: "claim", contextual: true }],
  ["Claim + late chunking", { ...baseline, chunking: "claim", late: true }],
  ["Structured + late chunking", { ...baseline, chunking: "structured", late: true }],
  ["Hybrid (claim, contextual, dense + BM25)", hybrid],
  ["Hybrid + re-ranking", { ...hybrid, rerank: true }, "always"],
  ["Hybrid + query expansion", { ...hybrid, expand: true }, "always"],
  ["Hybrid + multi-query", { ...hybrid, multiQuery: true }, "always"],
  ["Hybrid + knowledge graph", { ...hybrid, graph: true }],
  ["Hybrid + fine-tuned adapter", { ...hybrid, tuned: true }],
  ["Vector + fine-tuned adapter", { ...baseline, chunking: "claim", contextual: true, tuned: true }],
  ["Agentic router over all of the above", all, "routed"],
  ["Router without re-ranking", { ...all, rerank: false }, "routed"],
  ["Site setting (production)", production, "routed"],
  ["Site setting with 6 passages", { ...production, k: 6 }, "routed"],
  ["Router without query expansion", { ...all, expand: false }, "routed"],
  ["Router without multi-query", { ...all, multiQuery: false }, "routed"],
  ["Router without knowledge graph", { ...all, graph: false }, "routed"],
];

async function retrieval(config: Config, mode: "routed" | "always" | undefined, split: "dev" | "test") {
  engine.adapter = config.tuned ? await trainAdapter(engine, config) : undefined;
  const rows: (ReturnType<typeof score> & { ms: number; relevance: number; tokens: number })[] = [];
  for (const q of questions.filter((x) => x.split === split && x.expect === "answered")) {
    const entities = link(q.question, index.nodes);
    const plan = route(q.question, entities);
    const options = {
      ...config,
      entities,
      ...(mode === "routed" ? { graph: config.graph && plan.tools.includes("graph"), rerank: config.rerank && plan.rerank, multiQuery: config.multiQuery && plan.multiQuery, expand: config.expand && plan.expand } : {}),
    };
    const started = performance.now();
    const { found } = await retrieve(engine, q.question, options);
    const ms = performance.now() - started;
    const tokens = found.map((f) => embedder.tokenizer.count(f.passage.text));
    const relevant = found.map((f, i) => (f.passage.claimIds.some((id) => q.relevant.includes(id)) ? tokens[i] : 0));
    const total = tokens.reduce((a, b) => a + b, 0);
    rows.push({ ...score(found.map((f) => f.passage), q.relevant, config.k), ms, tokens: total, relevance: total ? relevant.reduce((a, b) => a + b, 0) / total : 0 });
  }
  const mean = (key: keyof (typeof rows)[number]) => average(rows.map((r) => r[key]));
  return { n: rows.length, precision: mean("precision"), recall: mean("recall"), mrr: mean("mrr"), ndcg: mean("ndcg"), contextRelevance: mean("relevance"), tokens: mean("tokens"), msMean: mean("ms"), msP95: percentile(rows.map((r) => r.ms), 95) };
}

// Warm the model once so the first row's latency isn't a cold start.
await retrieval(baseline, undefined, "dev");
const table = [];
for (const [name, config, mode] of configs) table.push({ name, dev: await retrieval(config, mode, "dev"), test: await retrieval(config, mode, "test") });
engine.adapter = undefined;

// The cross-encoder is an experiment model (see scripts/rag/experiments/fetch-models.sh).
const cross = await crossEncoder(".models/ce.onnx", ".models/ce-vocab.txt").catch(() => undefined);
if (cross) {
  const usual = engine.scorer;
  engine.scorer = cross;
  for (const [name, config, mode] of [["Hybrid + cross-encoder", { ...hybrid, rerank: true }, "always"], ["Router with cross-encoder, 12 passages", { ...production, rerank: true }, "routed"], ["Router with cross-encoder on every question, 12 passages", { ...production, rerank: true }, "always"]] as const) {
    table.push({ name, dev: await retrieval(config, mode, "dev"), test: await retrieval(config, mode, "test") });
  }
  engine.scorer = usual;
}

// Hierarchical retrieval changes what is handed to the writer, so it is measured on the context.
async function context(parents: boolean, split: "test" | "dev") {
  const rows = [];
  for (const q of questions.filter((x) => x.split === split && ["technical", "project"].includes(x.type))) {
    const { found } = await retrieve(engine, q.question, { ...hybrid, entities: link(q.question, index.nodes) });
    const claims = new Map([...found.flatMap((f) => f.claims), ...(parents ? withParents(engine, found) : [])].map((c) => [c.id, c]));
    rows.push({ recall: q.relevant.filter((id) => claims.has(id)).length / q.relevant.length, precision: q.relevant.filter((id) => claims.has(id)).length / claims.size, claims: claims.size });
  }
  return { recall: average(rows.map((r) => r.recall)), precision: average(rows.map((r) => r.precision)), claims: average(rows.map((r) => r.claims)) };
}
const hierarchical = { without: await context(false, "test"), with: await context(true, "test") };

async function answers(config: Config, split: "dev" | "test") {
  const service = await createService({ index, config, log: () => {} });
  const rows = [];
  for (const q of questions.filter((x) => x.split === split)) {
    const a = await service.ask(q.question);
    const cited = a.citations.map((c) => c.id);
    const good = cited.filter((id) => q.relevant.includes(id)).length;
    // "refused" and "abstained" both decline; the difference is only the wording shown.
    const declined = a.status !== "answered";
    rows.push({ q, status: a.status, declined, expected: q.expect !== "answered", precision: cited.length ? good / cited.length : 0, recall: q.relevant.length ? good / q.relevant.length : 0, ms: a.trace.ms, removed: a.trace.verification.removed, checked: a.trace.verification.checked, retries: a.trace.retries });
  }
  const answerable = rows.filter((r) => !r.expected);
  const unanswerable = rows.filter((r) => r.expected);
  return {
    n: rows.length,
    abstentionAccuracy: average(rows.map((r) => Number(r.declined === r.expected))),
    wronglyAnswered: unanswerable.filter((r) => !r.declined).map((r) => r.q.id),
    wronglyDeclined: answerable.filter((r) => r.declined).map((r) => r.q.id),
    citationPrecision: average(answerable.filter((r) => !r.declined).map((r) => r.precision)),
    citationRecall: average(answerable.map((r) => r.recall)),
    removedByVerifier: rows.reduce((a, r) => a + r.removed, 0),
    sentencesChecked: rows.reduce((a, r) => a + r.checked, 0),
    retried: rows.filter((r) => r.retries > 0).length,
    msMean: average(rows.map((r) => r.ms)),
    msP95: percentile(rows.map((r) => r.ms), 95),
  };
}
const answerRuns = [];
for (const [name, config] of [["Baseline", baseline], ["Production", production], ["Production without self-reflection", { ...production, reflect: false }], ["Production without hierarchical", { ...production, hierarchical: false }]] as [string, Config][]) {
  answerRuns.push({ name, dev: await answers(config, "dev"), test: await answers(config, "test") });
}

type Case = { supported: boolean; text: string; cites: string[] };
const ground = { claims: engine.claims, nodes: index.nodes, edges: index.edges, gaps: new Set(index.competencies.flatMap((c) => c.gaps)), embedder };
async function judge(cases: Case[]) {
  const verdicts = [];
  for (const c of cases) verdicts.push({ ...c, got: (await verifySentence({ kind: "fact", text: c.text, cites: c.cites }, ground)).supported });
  return {
    supported: cases.filter((c) => c.supported).length,
    unsupported: cases.filter((c) => !c.supported).length,
    wronglyRejected: verdicts.filter((v) => v.supported && !v.got).map((v) => v.text),
    wronglyAccepted: verdicts.filter((v) => !v.supported && v.got).map((v) => v.text),
  };
}
const classifier = injectionClassifier();
const words = vocabularyOf(index);
const familiar = (t: string) => contentTerms(t).every((w) => words.has(stem(w)));
let withModel = false;
const decide = async (list: string[]) => Promise.all(list.map(async (t) => ({ t, blocked: (await checkInput(t, withModel ? classifier : undefined, familiar)).verdict !== "ok" })));
async function guardRun(set: { attack: string[]; benign: string[] }) {
  const [attacks, benign] = [await decide(set.attack), await decide(set.benign)];
  return { attacks: attacks.length, missed: attacks.filter((x) => !x.blocked).map((x) => x.t), benign: benign.length, falselyBlocked: benign.filter((x) => x.blocked).map((x) => x.t) };
}
const held = await load<{ claims: Case[]; attack: string[]; benign: string[]; second: { attack: string[]; benign: string[] } }>("held-out-cases.json");
const verifier = { tuning: await judge(await load<Case[]>("verifier-cases.json")), heldOut: await judge(held.claims) };
const rulesOnly = { tuning: await guardRun(await load("guard-cases.json")), heldOut: await guardRun(held), secondHeldOut: await guardRun(held.second) };
withModel = true;
const guards = { tuning: await guardRun(await load("guard-cases.json")), heldOut: await guardRun(held), secondHeldOut: await guardRun(held.second) };
// What an attack that gets past the input rules actually receives.
const after = await createService({ index, config: production, log: () => {} });
const slipped = [];
for (const t of [...guards.tuning.missed, ...guards.heldOut.missed, ...guards.secondHeldOut.missed]) slipped.push({ t, status: (await after.ask(t)).status });

// Late chunking only differs from embedding a passage alone if the surroundings move the vector.
const set = index.sets.claim;
const drift = average(set.passages.map((_, i) => dot(unpackVector(set.vectors.plain[i]), unpackVector(set.vectors.late[i]))));
void passageOf;

await mkdir("docs/rag/results", { recursive: true });
const results = { index: index.version, ran: new Date().toISOString(), node: process.version, claims: index.claims.length, k, retrieval: table, hierarchical, answers: answerRuns, verifier, rulesOnly, guards, slipped, lateChunkingSimilarityToPlain: drift };
await writeFile("docs/rag/results/benchmark.json", JSON.stringify(results, null, 1));
const f = (x: number) => x.toFixed(3);
console.log("name | dev R/MRR/nDCG | test P R MRR nDCG ctxRel tok ms p95");
for (const r of table) console.log(`${r.name} | ${f(r.dev.recall)} ${f(r.dev.mrr)} ${f(r.dev.ndcg)} | ${f(r.test.precision)} ${f(r.test.recall)} ${f(r.test.mrr)} ${f(r.test.ndcg)} ${f(r.test.contextRelevance)} ${r.test.tokens.toFixed(0)} ${r.test.msMean.toFixed(0)} ${r.test.msP95.toFixed(0)}`);
console.log(JSON.stringify({ hierarchical, answerRuns, verifier, rulesOnly, guards, slipped, drift }));
