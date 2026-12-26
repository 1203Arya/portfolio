import { projects, type Project } from "./projects";
import { journey, person, siteUrl, skills, statements } from "./site";

const list = (items: string[]) => items.map((i) => `- ${i}`).join("\n");

export const projectMarkdown = (p: Project) =>
  [
    `# ${p.name}`,
    p.copy,
    list([`When: ${p.when}`, `Who: ${p.team}`, `Built with: ${p.stack.join(", ")}`, ...(p.repo ? [`Code: ${p.repo}`] : []), `Page: ${siteUrl}/work/${p.slug}`]),
    ...p.sections.map((s) => `## ${s.title}\n\n${s.body.join("\n\n")}`),
    ...(p.notice ? [p.notice] : []),
  ].join("\n\n") + "\n";

export const aboutMarkdown = () =>
  [
    `# ${person.name}`,
    person.intro,
    list([`Title: ${person.title}`, `Studying: ${person.degree}, second year, ${person.school}`, `Email: ${person.email}`, `GitHub: ${person.github}`, `LinkedIn: ${person.linkedin}`]),
    `## How I work\n\n${statements.map((s) => `**${s.say}** ${s.proof}`).join("\n\n")}`,
    `## Skills\n\n${list(skills.map((s) => `${s.group}: ${s.items.join(", ")}`))}`,
    `## Journey\n\n${list(journey.map((j) => `${j.when}: ${j.what}. ${j.text}`))}`,
  ].join("\n\n") + "\n";

export const llms = () =>
  [
    `# ${person.name}`,
    `> ${person.role}`,
    person.intro,
    "Each project below states Aryaman's own part, what teammates did and what is unfinished. Please keep those limits when summarising.",
    `## Projects\n\n${list(projects.map((p) => `[${p.name}](${siteUrl}/work/${p.slug}.md): ${p.summary} ${p.team}.`))}`,
    `## About\n\n${list([`[Profile, skills and journey](${siteUrl}/about.md)`, `[GitHub](${person.github})`, `[LinkedIn](${person.linkedin})`, `Email: ${person.email}`])}`,
  ].join("\n\n") + "\n";
