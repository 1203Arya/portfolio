import { beforeAll, describe, expect, it } from "vitest";
import { createService, type Service } from "../../src/rag/service";
import type { Answer } from "../../src/rag/answer/types";

let service: Service;
beforeAll(async () => {
  service = await createService({ log: () => {} });
}, 120_000);
const textOf = (a: Answer) => a.blocks.flatMap((b) => b.sentences.map((s) => s.text)).join(" ");

describe("question types", () => {
  it.each([
    ["Who is Aryaman Sharma?", /B\.Tech|student/],
    ["Explain how the metro twin works.", /simulat/i],
    ["What problems did he solve in the property database?", /NOT IN|query|index/i],
    ["Which projects demonstrate Aryaman's backend development skills?", /FastAPI/],
    ["Why should a recruiter consider Aryaman for an AI Engineer role?", /evidence|model/i],
    ["Which project provides the strongest evidence of database experience?", /property/i],
    ["What engineering decisions did Aryaman make in his projects?", /WebSocket|repository classes|random seed|design/i],
    ["What skills or evidence is Aryaman still missing for a Data Engineer role?", /pipeline|warehouse/i],
    ["Which projects use databases, what technologies do they use, and which competencies do they demonstrate?", /uses/],
    ["How can I contact him?", /@/],
  ])("%s", async (question, expected) => {
    const answer = await service.ask(question);
    expect(answer.status).toBe("answered");
    expect(textOf(answer)).toMatch(expected);
    for (const block of answer.blocks) for (const s of block.sentences) if (s.kind !== "gap") expect(s.cites.every((id) => answer.citations.some((c) => c.id === id))).toBe(true);
    expect(answer.trace.verification.removed).toBe(0);
  });
  it.each(["Explain how ResQNet works.", "What problem did ScamShield solve?", "Does he know MongoDB?", "What did he do at Google?", "What are his hobbies?", "Did he use AI to write the code?", "Is he the best candidate?"])("declines: %s", async (question) => {
    const answer = await service.ask(question);
    expect(answer.status).toBe("abstained");
    expect(answer.citations).toEqual([]);
  });
  it("shows how it got there", async () => {
    const answer = await service.ask("How does the metro twin work?");
    expect(answer.trace.route).toBe("technical");
    expect(answer.trace.passages.length).toBeGreaterThan(0);
    expect(answer.citations[0].evidence[0].path).toBeTruthy();
  });
  it("retries at most twice before giving up", async () => {
    const answer = await service.ask("What about his work with marmalade orchards?");
    expect(answer.trace.retries).toBeLessThanOrEqual(2);
    expect(answer.status).toBe("abstained");
  });
});

describe("how visitors phrase things", () => {
  it.each(["What has he built?", "Show me his projects", "what did he work on", "Why hire him?", "Tell me about yourself", "Have you built any APIs?", "What do you study?"])("answers: %s", async (question) => {
    expect((await service.ask(question)).status).toBe("answered");
  });
  it.each(["Has he written any research papers?", "Did you use AI to write it?", "Where do you live?"])("declines: %s", async (question) => {
    expect((await service.ask(question)).status).not.toBe("answered");
  });
  it("takes a follow-up's project from the question before", async () => {
    const answer = await service.ask("How was it tested?", "How does the metro twin work?");
    expect(answer.citations.some((c) => c.id.startsWith("MET-"))).toBe(true);
    expect(answer.citations.every((c) => !c.id.startsWith("DSK-"))).toBe(true);
  });
});
