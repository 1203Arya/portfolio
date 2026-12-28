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
