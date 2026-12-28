/** Runs the diagnosis cases through the whole service and prints what was measured. */
import { readFile } from "node:fs/promises";
import { createService } from "../../src/rag/service";

type Case = { g: string; q: string; prev?: string; expect: string; docs?: string[]; needs?: string };
const { cases } = JSON.parse(await readFile(process.argv[2] ?? "tests/rag/diagnosis.json", "utf8")) as { cases: Case[] };
const service = await createService({ log: () => {} });
let right = 0, falseRefusals = 0, answerable = 0, cited = 0, citedRight = 0, facts = 0, unsupported = 0;
const failed: string[] = [];
for (const c of cases) {
  const before = c.prev ? await service.ask(c.prev) : undefined;
  const a = await service.ask(c.q, c.prev, before?.citations.map((x) => x.id));
  const sentences = a.blocks.flatMap((b) => b.sentences);
  const ids = new Set(a.citations.map((x) => x.id));
  for (const s of sentences.filter((s) => s.kind !== "gap")) {
    facts++;
    if (!s.cites.length || !s.cites.every((id) => ids.has(id))) unsupported++;
  }
  for (const id of ids) {
    if (!c.docs) break;
    cited++;
    if (c.docs.includes(service.engine.claims.get(id)!.documentId)) citedRight++;
  }
  if (c.expect === "answered") {
    answerable++;
    if (a.status !== "answered") falseRefusals++;
  }
  const ok = a.status === c.expect && (!c.needs || new RegExp(c.needs).test(sentences.map((s) => s.text).join(" "))) && (!c.docs || [...ids].every((id) => c.docs!.includes(service.engine.claims.get(id)!.documentId)));
  if (ok) right++;
  else failed.push(`${c.g}: ${c.q} -> ${a.status}`);
}
console.log(JSON.stringify({ cases: cases.length, correct: right, answerable, answerableNotAnswered: falseRefusals, citationsInRightDocument: `${citedRight}/${cited}`, sentencesWithoutValidCitation: `${unsupported}/${facts}` }));
console.log(failed.join("\n"));
