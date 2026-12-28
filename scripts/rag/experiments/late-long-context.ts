/**
 * Late chunking with a long-context model (jina-embeddings-v2-small-en, 8192 tokens), so each passage
 * can be read with its whole project around it. Compares plain, contextual and late vectors.
 *   sh scripts/rag/experiments/fetch-models.sh && npx tsx scripts/rag/experiments/late-long-context.ts
 */
import { readFile, writeFile } from "node:fs/promises";
import { average, score } from "../../../src/rag/eval/metrics";
import { buildIndex } from "../../../src/rag/ingest/build";
import { context } from "../../../src/rag/ingest/chunk";
import { Embedder, dot, mean } from "../../../src/rag/model/embedder";
import { openModel, runModel } from "../../../src/rag/model/onnx";
import { Tokenizer, type Token } from "../../../src/rag/model/tokenizer";

const session = await openModel(".models/jina.onnx");
const tokenizer = new Tokenizer(await readFile(".models/jina-vocab.txt", "utf8"));
const vectors = async (pieces: Token[]) => {
  const tokens = tokenizer.wrap(pieces);
  if (tokens.length > 8192) throw new Error("Document is longer than the model's window");
  const data = await runModel(session, tokens);
  const size = data.length / tokens.length;
  return tokens.map((_, i) => data.slice(i * size, (i + 1) * size));
};
const embed = async (text: string) => mean(await vectors(tokenizer.pieces(text)));

const index = await buildIndex(await Embedder.load());
const claims = index.claims;
const documents = [...new Set(claims.map((c) => c.documentId))];
const late = new Map<string, Float32Array>();
let longest = 0;
for (const id of documents) {
  const members = claims.filter((c) => c.documentId === id);
  let text = "";
  const spans = members.map((c) => {
    const start = text.length;
    text += c.text + " ";
    return { id: c.id, start, end: text.length };
  });
  const pieces = tokenizer.pieces(text);
  longest = Math.max(longest, pieces.length);
  const all = (await vectors(pieces)).slice(1, -1);
  for (const s of spans) late.set(s.id, mean(all.filter((_, i) => pieces[i].start >= s.start && pieces[i].end <= s.end)));
}

const sets = {
  "plain": await Promise.all(claims.map((c) => embed(c.text))),
  "contextual": await Promise.all(claims.map((c) => embed(`${context(c)} ${c.text}`))),
  "late": claims.map((c) => late.get(c.id)!),
};
const { questions } = JSON.parse(await readFile("knowledge/benchmark.json", "utf8")) as { questions: { split: string; expect: string; question: string; relevant: string[] }[] };
const results: Record<string, unknown>[] = [];
for (const [name, set] of Object.entries(sets)) {
  const row: Record<string, unknown> = { name, longestDocumentTokens: longest };
  for (const split of ["dev", "test"]) {
    const rows: ReturnType<typeof score>[] = [];
    for (const q of questions.filter((x) => x.split === split && x.expect === "answered")) {
      const v = await embed(q.question);
      const top = claims.map((c, i) => ({ claimIds: [c.id], s: dot(v, set[i]) })).sort((a, b) => b.s - a.s).slice(0, 6);
      rows.push(score(top, q.relevant, 6));
    }
    row[split] = Object.fromEntries((["precision", "recall", "mrr", "ndcg"] as const).map((k) => [k, Number(average(rows.map((r) => r[k])).toFixed(3))]));
  }
  results.push(row);
}
await writeFile("docs/rag/results/late-long-context.json", JSON.stringify(results, null, 1));
for (const r of results) console.log(JSON.stringify(r));
