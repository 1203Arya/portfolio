import { writeFile } from "node:fs/promises";
import { suggested } from "../../src/components/ask/suggested";
import { createService } from "../../src/rag/service";
import { Embedder } from "../../src/rag/model/embedder";
import { buildIndex, chunkings, writeIndex } from "../../src/rag/ingest/build";

const started = Date.now();
const index = await buildIndex(await Embedder.load());
await writeIndex(index);
console.log(
  `index ${index.version}: ${index.claims.length} claims, ${chunkings.map((c) => `${index.sets[c].passages.length} ${c}`).join(", ")} passages, ` +
    `${index.nodes.length} nodes, ${index.edges.length} edges, ${index.excluded.length} excluded, ${Date.now() - started} ms`,
);
for (const e of index.excluded) console.log(`  left out ${e.id}: ${e.reason}`);

// The page's own suggested questions, answered now by the same service and checks the visitor would get.
const service = await createService({ index, log: () => {} });
const ready: Record<string, object> = {};
for (const question of suggested) {
  const { status, blocks, citations, followUps, trace } = await service.ask(question);
  if (status !== "answered") throw new Error(`Suggested question has no answer: ${question}`);
  ready[question] = { status, blocks: blocks.map((b) => ({ title: b.title, sentences: b.sentences.map((s) => ({ kind: s.kind, text: s.text, cites: s.cites })) })), citations, followUps, trace };
}
await writeFile("src/rag/generated/ready.json", JSON.stringify(ready));
