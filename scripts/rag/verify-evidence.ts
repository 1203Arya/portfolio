import { readFile } from "node:fs/promises";
import path from "node:path";
import { loadKnowledge, checkEvidence } from "../../src/rag/ingest/load";

// RAG_EVIDENCE_DIR holds one checkout per source, in a folder named after the source id in knowledge/sources.json.
const root = process.env.RAG_EVIDENCE_DIR;
const directories: Record<string, string> = { site: process.cwd() };
const { sources } = JSON.parse(await readFile("knowledge/sources.json", "utf8")) as { sources: { id: string }[] };
if (root) for (const { id } of sources) if (id !== "site") directories[id] = path.join(root, id);

const { claims } = await loadKnowledge();
const checks = await checkEvidence(claims, directories);
const count = (r: string) => checks.filter((c) => c.result === r).length;
console.log(`evidence: ${count("found")} found, ${count("missing")} missing, ${count("unchecked")} unchecked (local runs, confirmations or no checkout)`);
for (const c of checks.filter((c) => c.result === "missing")) console.log(`  MISSING ${c.claimId} ${c.source} ${c.path}`);
if (count("missing")) process.exit(1);
