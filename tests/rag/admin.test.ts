import { execFile } from "node:child_process";
import { cp, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadKnowledge } from "../../src/rag/ingest/load";

const exec = promisify(execFile);
let root: string;
const admin = (...args: string[]) => exec("npx", ["tsx", "scripts/rag/admin.ts", ...args, "--root", root]);
const claim = async (id: string) => (await loadKnowledge(root)).claims.find((c) => c.id === id);

beforeAll(async () => {
  root = await mkdtemp(path.join(tmpdir(), "admin-"));
  await cp("knowledge", path.join(root, "knowledge"), { recursive: true });
});
afterAll(() => rm(root, { recursive: true }));

describe("knowledge admin", () => {
  it("adds as unverified, confirms, corrects back to unverified, removes, and keeps history", async () => {
    await admin("add", "TEST-1", "--file", "profile", "--section", "held", "--category", "education", "--text", "A test fact.", "--evidence-source", "confirmed", "--evidence-path", "chat");
    expect((await claim("TEST-1"))?.status).toBe("UNVERIFIED");
    await admin("status", "TEST-1", "USER_CONFIRMED", "--reason", "he said so");
    expect((await claim("TEST-1"))?.status).toBe("USER_CONFIRMED");
    await admin("correct", "TEST-1", "--text", "A better test fact.", "--reason", "typo");
    expect((await claim("TEST-1"))?.status).toBe("UNVERIFIED");
    await admin("remove", "TEST-1", "--reason", "done");
    expect(await claim("TEST-1")).toBeUndefined();
    const history = (await readFile(path.join(root, "knowledge/history.jsonl"), "utf8")).trim().split("\n");
    expect(history.map((l) => JSON.parse(l).action)).toEqual(["add", "status", "correct", "remove"]);
  });
  it("changes nothing when the result would be invalid", async () => {
    // MET-001 backs graph relationships, so removing it would leave them without evidence.
    await expect(admin("remove", "MET-001", "--reason", "test")).rejects.toThrow(/Nothing changed/);
    expect(await claim("MET-001")).toBeDefined();
  });
});
