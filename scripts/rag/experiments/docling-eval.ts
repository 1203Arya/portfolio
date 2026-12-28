/** Scores Docling's chunks and ours with the same vector search on the same questions. */
import { readFile, writeFile } from "node:fs/promises";
import { average, score } from "../../../src/rag/eval/metrics";
import { readIndex, unpackVector } from "../../../src/rag/ingest/build";
import { Embedder, dot } from "../../../src/rag/model/embedder";

const index = await readIndex();
const embedder = await Embedder.load();
const docling = JSON.parse(await readFile(process.argv[2], "utf8")) as { text: string; indexText: string }[];
const { questions } = JSON.parse(await readFile("knowledge/benchmark.json", "utf8")) as { questions: { split: string; expect: string; question: string; relevant: string[] }[] };

type Set_ = { claimIds: string[]; text: string; vector: Float32Array }[];
const withClaims = async (text: string, search: string) => ({ claimIds: index.claims.filter((c) => text.includes(c.text)).map((c) => c.id), text, vector: await embedder.embed(search) });
const sets: Record<string, Set_> = {
  "Docling HybridChunker": [],
  "Docling HybridChunker with its headings": [],
};
for (const c of docling) {
  sets["Docling HybridChunker"].push(await withClaims(c.text, c.text));
  sets["Docling HybridChunker with its headings"].push(await withClaims(c.text, c.indexText));
}
for (const [name, chunking, variant] of [["Ours, structured", "structured", "plain"], ["Ours, structured with context", "structured", "contextual"], ["Ours, one claim each with context", "claim", "contextual"]] as const) {
  const set = index.sets[chunking];
  sets[name] = set.passages.map((p, i) => ({ claimIds: p.claimIds, text: p.text, vector: unpackVector(set.vectors[variant][i]) }));
}

const results = [];
for (const [name, set] of Object.entries(sets)) {
  const row: Record<string, unknown> = { name, chunks: set.length, claimsCovered: new Set(set.flatMap((c) => c.claimIds)).size };
  for (const split of ["dev", "test"]) {
    const rows: (ReturnType<typeof score> & { tokens: number })[] = [];
    for (const q of questions.filter((x) => x.split === split && x.expect === "answered")) {
      const v = await embedder.embed(q.question);
      const top = [...set].sort((a, b) => dot(v, b.vector) - dot(v, a.vector)).slice(0, 6);
      rows.push({ ...score(top, q.relevant, 6), tokens: top.reduce((n, c) => n + embedder.tokenizer.count(c.text), 0) });
    }
    row[split] = Object.fromEntries((["precision", "recall", "mrr", "ndcg", "tokens"] as const).map((k) => [k, Number(average(rows.map((r) => r[k])).toFixed(3))]));
  }
  results.push(row);
}
await writeFile("docs/rag/results/chunking-docling.json", JSON.stringify(results, null, 1));
for (const r of results) console.log(JSON.stringify(r));
