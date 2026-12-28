import { describe, expect, it } from "vitest";
import { parsePractice, readPractice } from "../../src/lib/leetcode";
import { asksPractice, practiceAnswer } from "../../src/rag/leetcode";

const body = { data: { matchedUser: { submitStatsGlobal: { acSubmissionNum: [{ difficulty: "All", count: 12 }] }, tagProblemCounts: { fundamental: [{ tagName: "Array", problemsSolved: 7 }, { tagName: "<script>", problemsSolved: 9 }], advanced: [{ tagName: "Dynamic Programming", problemsSolved: 2 }] } } } };

describe("LeetCode practice", () => {
  it("keeps plain topics, most solved first", () => {
    expect(parsePractice(body)?.topics).toEqual([{ name: "Array", count: 7 }, { name: "Dynamic Programming", count: 2 }]);
    expect(practiceAnswer(parsePractice(body)!).sentence.text).toContain("solved 12 problems");
  });
  it("shows nothing when the profile can't be read", async () => {
    expect(parsePractice({ data: { matchedUser: null } })).toBeNull();
    expect(await readPractice(async () => Promise.reject(new Error("down")))).toBeNull();
  });
  it("recognises questions about practice", () => {
    expect(asksPractice("Which DSA topics has he practised?")).toBe(true);
    expect(asksPractice("Show me his leetcode")).toBe(true);
    expect(asksPractice("How does the metro twin work?")).toBe(false);
  });
});
