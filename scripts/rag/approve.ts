/**
 * Shows what has changed since the knowledge was last reviewed. Each new or changed claim and each other
 * changed file is approved only by naming it, so nothing reaches the site under a yes given to something else.
 *   npm run rag:approve                                        show what is waiting
 *   npm run rag:approve -- --confirm MET-030,graph.json        approve, naming everything shown
 */
import { parseArgs } from "node:util";
import { review } from "../../src/rag/ingest/approval";

const { values } = parseArgs({ options: { confirm: { type: "string" }, root: { type: "string" } } });
const confirm = (values.confirm ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const result = await review(values.root ?? process.cwd(), { confirm });

if (!result.changed.length) console.log("Nothing has changed.");
else {
  console.log(`Changed: ${result.changed.join(", ")}`);
  for (const c of result.claims) console.log(`\n  ${c.id} (${c.section})\n  ${c.text}\n${c.warnings.map((w) => `    ! ${w}`).join("\n")}`);
  for (const f of result.files) console.log(`\n  ${f}\n    ! read \`git diff knowledge/${f}\``);
  if (result.approved) console.log("\nApproved.");
  else {
    console.log("\nNothing approved. Read the above and `git diff knowledge/`.");
    console.log(`To approve, name each one: npm run rag:approve -- --confirm ${result.unnamed.join(",")}`);
    if (values.confirm) process.exitCode = 1;
  }
}
