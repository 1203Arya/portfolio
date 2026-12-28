/**
 * A record of the knowledge files as last reviewed. Content checks can't tell a false sentence from a
 * true one, so nothing changed or imported is used until someone has read it and approved it.
 */
import { createHash } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";

const record = (root: string) => path.join(root, "knowledge/approved.json");

async function fingerprint(root: string) {
  const claims = (await readdir(path.join(root, "knowledge/claims"))).filter((f) => f.endsWith(".json")).map((f) => `claims/${f}`);
  const out: Record<string, string> = {};
  for (const file of [...claims, "graph.json", "roles.json", "sources.json"].sort()) out[file] = createHash("sha256").update(await readFile(path.join(root, "knowledge", file))).digest("hex");
  return out;
}

type Raw = { id: string; text: string; status?: string; visibility?: string; evidence: { source?: string; path: string; contains?: string }[] };
type ClaimFile = { document: object; defaults: Partial<Raw> & { source: string }; sections: { title: string; claims: Raw[] }[] };

async function claimsIn(root: string) {
  const out: (Raw & { key: string; source: string; file: string; section: string })[] = [];
  const folder = path.join(root, "knowledge/claims");
  for (const name of (await readdir(folder)).filter((f) => f.endsWith(".json")).sort()) {
    const file = JSON.parse(await readFile(path.join(folder, name), "utf8")) as ClaimFile;
    for (const section of file.sections) {
      for (const c of section.claims) {
        // A claim is new again if anything a visitor sees of it changes, or something makes it usable that wasn't.
        const key = hash(JSON.stringify([c.text, c.status ?? file.defaults.status, c.visibility ?? file.defaults.visibility, c.evidence, section.title, file.document]));
        out.push({ ...c, key, source: file.defaults.source, file: `claims/${name}`, section: section.title });
      }
    }
  }
  return out;
}

const hash = (t: string) => createHash("sha256").update(t).digest("hex").slice(0, 16);
const words = (t: string) => t.match(/[\p{L}\p{N}]{2,}/gu) ?? [];

export type Waiting = { id: string; file: string; section: string; text: string; warnings: string[] };

/** Claims whose wording nobody has approved, with what a reviewer should look twice at. */
export async function waiting(root: string): Promise<Waiting[]> {
  const approved = await readFile(record(root), "utf8").then((t) => new Set<string>(JSON.parse(t).claims ?? []), () => new Set<string>());
  const all = await claimsIn(root);
  const known = new Set(all.filter((c) => approved.has(c.key)).flatMap((c) => words(c.text.toLowerCase())));
  const out: Waiting[] = [];
  for (const c of all.filter((c) => !approved.has(c.key))) {
    const warnings: string[] = [];
    let found = false;
    for (const e of c.evidence) {
      // Only this site's own files can be opened here.
      if ((e.source ?? c.source) !== "site" || !e.contains) continue;
      const file = path.resolve(root, e.path);
      if (file.startsWith(path.resolve(root) + path.sep)) found ||= (await readFile(file, "utf8").catch(() => "")).includes(e.contains);
    }
    if (!found) warnings.push("no evidence a script can check here");
    else warnings.push("its evidence text exists, which doesn't show that it supports this sentence");
    if (/(?!\p{Script=Latin})\p{L}/u.test(c.text)) warnings.push("not written in English letters");
    const fresh = [...new Set(words(c.text).filter((w) => !known.has(w.toLowerCase())))];
    if (fresh.length) warnings.push(`words no approved claim uses: ${fresh.slice(0, 8).join(", ")}`);
    out.push({ id: c.id, file: c.file, section: c.section, text: c.text, warnings });
  }
  return out;
}

/**
 * The approval step. There is no blanket yes: every new or changed claim has to be named in `confirm`, and
 * so does every other changed file. Nothing is recorded unless everything waiting is named.
 */
export async function review(root: string, { confirm = [] as string[] } = {}) {
  const changed = await unapproved(root);
  const claims = changed.length ? await waiting(root) : [];
  // Graph, role and source files, and claim files where something was only removed or reordered.
  const files = changed.filter((f) => !claims.some((c) => c.file === f));
  const unnamed = [...claims.map((c) => c.id), ...files].filter((name) => !confirm.includes(name));
  const approved = changed.length > 0 && !unnamed.length;
  if (approved) await approve(root);
  return { changed, claims, files, unnamed, approved };
}

/** Files added, removed or edited since the last approval. A missing record approves nothing. */
export async function unapproved(root: string) {
  const now = await fingerprint(root);
  const then: Record<string, string> = await readFile(record(root), "utf8").then((t) => JSON.parse(t).files ?? {}, () => ({}));
  return [...new Set([...Object.keys(now), ...Object.keys(then)])].filter((f) => now[f] !== then[f]);
}

export const approve = async (root: string) =>
  writeFile(record(root), JSON.stringify({ files: await fingerprint(root), claims: (await claimsIn(root)).map((c) => c.key) }, null, 2) + "\n");
