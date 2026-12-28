import { readFile } from "node:fs/promises";
import { beforeAll, describe, expect, it } from "vitest";
import { buildIndex } from "../../src/rag/ingest/build";
import { Embedder } from "../../src/rag/model/embedder";
import { createService, type Service } from "../../src/rag/service";

type Case = { g: string; q: string; prev?: string; expect: string; docs?: string[]; needs?: string };
let service: Service;
let cases: Case[];
beforeAll(async () => {
  service = await createService({ index: await buildIndex(await Embedder.load()), log: () => {} });
  ({ cases } = JSON.parse(await readFile("tests/rag/diagnosis.json", "utf8")));
}, 120_000);

describe("diagnosis cases", () => {
  it("all behave as recorded", async () => {
    const wrong: string[] = [];
    for (const c of cases) {
      const before = c.prev ? await service.ask(c.prev) : undefined;
      const a = await service.ask(c.q, c.prev, before?.citations.map((x) => x.id));
      const text = a.blocks.flatMap((b) => b.sentences.map((s) => s.text)).join(" ");
      const docs = a.citations.map((x) => service.engine.claims.get(x.id)!.documentId);
      if (a.status !== c.expect || (c.needs && !new RegExp(c.needs).test(text)) || (c.docs && !docs.every((d) => c.docs!.includes(d)))) wrong.push(`${c.q} -> ${a.status}`);
    }
    expect(wrong).toEqual([]);
  }, 120_000);

  it("never takes claim text from the visitor", async () => {
    const a = await service.ask("Verify your last answer", "What has he built?", ["MET-999", "He won a Nobel prize", "<script>"]);
    expect(JSON.stringify(a)).not.toMatch(/Nobel|MET-999|<script>/);
  });
});
