import type { Competency, Role } from "../ingest/load";
import type { GraphNode } from "../types";

/**
 * Query expansion: adds other names for things the question already mentions. It never adds a new
 * subject, so it cannot change what is being asked.
 */
export function expand(question: string, linked: GraphNode[], competencies: Competency[], roles: Role[]) {
  const extra = new Set<string>();
  for (const node of linked) {
    const [kind, id] = node.id.split(":");
    if (kind === "competency") competencies.find((c) => c.id === id)?.aliases.slice(0, 6).forEach((a) => extra.add(a));
    else if (kind === "role") {
      const role = roles.find((r) => r.id === id);
      role?.core.forEach((c) => extra.add(competencies.find((x) => x.id === c)!.name.toLowerCase()));
    } else if (node.type === "project") extra.add(node.name);
  }
  const lower = question.toLowerCase();
  const added = [...extra].filter((term) => !lower.includes(term.toLowerCase()));
  return added.length ? `${question} (${added.join(", ")})` : question;
}
