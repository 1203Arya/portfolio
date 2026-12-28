import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { offTopic } from "../../src/rag/guard/topic";

describe("unrelated questions", () => {
  it.each(["Who’s the pm of india", "What is the capital of France?", "what is 2+2", "Tell me a joke", "Write me a poem about the sea", "weather in delhi today", "Who won the world cup?"])("are turned away: %s", (q) => {
    expect(offTopic(q)).toBe(true);
  });

  it("never include a benchmark question that has an answer", async () => {
    const { questions } = JSON.parse(await readFile("knowledge/benchmark.json", "utf8")) as { questions: { question: string; previous?: string; expect: string }[] };
    expect(questions.filter((q) => q.expect === "answered" && offTopic(q.question, q.previous)).map((q) => q.question)).toEqual([]);
  });

  it.each(["Show me his skills", "uske skills dikhao", "metro kaise kaam karta hai?", "usne database mein kya kiya?", "Which indexes did he add?", "Who is Aryaman?", "How can I contact him?", "What is PostgreSQL used for here?", "hi", "Is the metro twin deployed?", "Explain the permission system he built", "What does the CI pipeline run?"])("leave this alone: %s", (q) => {
    expect(offTopic(q)).toBe(false);
  });

  it("keeps a follow-up to a question about him", () => {
    expect(offTopic("Why is that?", "How was Desktop Control tested?")).toBe(false);
    expect(offTopic("Who is the pm of india", "How was Desktop Control tested?")).toBe(true);
  });
});
