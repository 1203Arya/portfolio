/**
 * Owner-only editing of the knowledge base. It works on the files in knowledge/ on your own machine;
 * the website has no way to write to them. Every change is validated and recorded in history.jsonl.
 */
import { appendFile, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { loadKnowledge } from "../../src/rag/ingest/load";
import { approve, unapproved } from "../../src/rag/ingest/approval";
import { statuses } from "../../src/rag/types";

const usage = `npm run rag:admin -- <command>
  list [--status UNVERIFIED]
  show <id>
  add <id> --file metro --section held --category testing --text "..." --evidence-source site --evidence-path README.md [--evidence-contains "..."]
  correct <id> --text "..." --reason "..."
  status <id> <VERIFIED|USER_CONFIRMED|UNVERIFIED|OUTDATED|DISPUTED> --reason "..."
  visibility <id> <public|private> --reason "..."
  remove <id> --reason "..."
New claims start UNVERIFIED. Rebuild with npm run rag:index after a change.`;

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    root: { type: "string" }, status: { type: "string" }, reason: { type: "string" }, text: { type: "string" }, file: { type: "string" },
    section: { type: "string" }, category: { type: "string" }, "evidence-source": { type: "string" }, "evidence-path": { type: "string" }, "evidence-contains": { type: "string" },
  },
});
const root = values.root ?? process.cwd();
const folder = path.join(root, "knowledge/claims");
type Raw = Record<string, unknown> & { id: string; text: string };
type File = { defaults: Record<string, unknown>; sections: { id: string; title: string; claims: Raw[] }[] };

const stop = (message: string): never => {
  console.error(message);
  process.exit(1);
};
const need = (name: keyof typeof values) => values[name] || stop(`--${name} is required`);

const files = new Map<string, File>();
for (const name of (await readdir(folder)).filter((f) => f.endsWith(".json"))) files.set(name, JSON.parse(await readFile(path.join(folder, name), "utf8")) as File);
function find(id: string) {
  for (const [name, file] of files) {
    for (const section of file.sections) {
      const claim = section.claims.find((c) => c.id === id);
      if (claim) return { name, file, section, claim };
    }
  }
  return stop(`no claim called ${id}`);
}

const [command, id, argument] = positionals;
const today = new Date().toISOString().slice(0, 10);

/** Writes, checks the whole knowledge base, and puts the old file back if the check fails. */
async function save(name: string, action: string, claimId: string, before: unknown, after: unknown) {
  const target = path.join(folder, name);
  // An edit made here is the owner's own, but it must not also approve changes nobody has read.
  const changed = await unapproved(root);
  if (changed.length) stop(`Nothing changed. Review and approve ${changed.join(", ")} first.`);
  const old = await readFile(target, "utf8");
  await writeFile(target, JSON.stringify(files.get(name), null, 2) + "\n");
  try {
    await approve(root);
    await loadKnowledge(root);
  } catch (error) {
    await writeFile(target, old);
    await approve(root);
    stop(`Nothing changed. ${(error as Error).message}`);
  }
  await appendFile(path.join(root, "knowledge/history.jsonl"), JSON.stringify({ date: new Date().toISOString(), action, id: claimId, reason: values.reason, before, after }) + "\n");
  console.log(`${action} ${claimId}. Run npm run rag:index to rebuild.`);
}

if (command === "list") {
  for (const [name, file] of files) for (const s of file.sections) for (const c of s.claims) {
    const status = (c.status ?? file.defaults.status) as string;
    if (!values.status || status === values.status) console.log(`${c.id}\t${status}\t${name}/${s.id}\t${c.text.slice(0, 80)}`);
  }
} else if (command === "show") {
  const { file, claim } = find(id);
  console.log(JSON.stringify({ ...file.defaults, ...claim }, null, 2));
} else if (command === "add") {
  const name = `${need("file")}.json`;
  const file = files.get(name) ?? stop(`no file called ${name}`);
  if ([...files.values()].some((f) => f.sections.some((s) => s.claims.some((c) => c.id === id)))) stop(`${id} already exists`);
  let section = file.sections.find((s) => s.id === need("section"));
  if (!section) file.sections.push((section = { id: need("section"), title: need("section"), claims: [] }));
  const claim: Raw = {
    id: id || stop(usage), category: need("category"), text: need("text"), status: "UNVERIFIED", confidence: "low", collected: today, updated: today,
    evidence: [{ source: need("evidence-source"), path: need("evidence-path"), ...(values["evidence-contains"] ? { contains: values["evidence-contains"] } : {}) }],
  };
  section.claims.push(claim);
  await save(name, "add", claim.id, null, claim);
} else if (command === "correct" || command === "status" || command === "visibility") {
  const { name, claim } = find(id);
  need("reason");
  const before = structuredClone(claim);
  if (command === "correct") {
    // New wording has not been checked against anything yet, so it loses its verified standing.
    Object.assign(claim, { text: need("text"), status: "UNVERIFIED" });
  } else if (command === "status") {
    if (!statuses.includes(argument as never)) stop(`status must be one of ${statuses.join(", ")}`);
    claim.status = argument;
    if (argument === "OUTDATED") claim.validTo = today.slice(0, 7);
  } else {
    if (argument !== "public" && argument !== "private") stop("visibility must be public or private");
    claim.visibility = argument;
  }
  claim.updated = today;
  await save(name, command, id, before, claim);
} else if (command === "remove") {
  const { name, section, claim } = find(id);
  need("reason");
  section.claims.splice(section.claims.indexOf(claim), 1);
  await save(name, "remove", id, claim, null);
} else console.log(usage);
