import { edgesFrom, edgesTo } from "../store/graph";
import { assessCompetency, assessRole, levelNames, roleBlocks, spread } from "../roles/assess";
import type { Engine, Found } from "../agent/retrieve";
import type { Plan } from "../agent/router";
import { authorise } from "../guard/retrieval";
import type { Claim, GraphNode } from "../types";
import type { Block, Sentence } from "./types";

const fact = (c: Claim): Sentence => ({ kind: "fact", text: c.text, cites: [c.id] });
const list = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);

/** Which kind of claim a question is after. */
const intents: [RegExp, string[]][] = [
  [/\b(problems?|solved?|bugs?|fix(ed)?|challenges?|difficult)/i, ["problem-solved"]],
  [/\b(test(s|ed|ing)?|validat|benchmark|measur|verif)/i, ["testing"]],
  [/\b(decisions?|decided?|why did|trade-?offs?|chose|choice)/i, ["engineering-decision"]],
  [/\b(missing|limits?|limitations?|unfinished|wrong|gaps?|not (yet )?(do|work)|weakness)/i, ["limitation"]],
  [/\b(how (does|do|did).*(work|built)|architecture|explain how|under the hood|structure)/i, ["project-architecture", "implementation"]],
  [/\b(stack|technolog|tools?|languages?|frameworks?|built with)\b/i, ["frameworks-tools", "programming-languages", "technical-skills"]],
  [/\b(who is|introduce|about (aryaman|him))\b/i, ["profile", "career-interests"]],
  [/\b(stud(y|ies|ying)|education|degree|college|university)\b/i, ["education"]],
  [/\b(leader|club)\b/i, ["leadership"]],
  [/\b(goal|interests?|aspir|want(s)? to|career)\b/i, ["career-interests", "profile"]],
  [/\b(journey|learn(ed|t|ing)?|started|progress)\b/i, ["learning-journey"]],
  [/\b(internship|job|employ|work experience|company)\b/i, ["professional-experience"]],
  [/\b(contact|email|reach|github)\b/i, ["profile"]],
  [/\b(when|how long|how many (days|weeks|months)|in (one|two|three) (days?|weeks?))\b/i, ["independent-projects", "learning-journey"]],
];
export const wanted = (question: string) => new Set(intents.filter(([p]) => p.test(question)).flatMap(([, c]) => c));

const unique = (claims: Claim[]) => [...new Map(claims.map((c) => [c.id, c])).values()];

function grouped(claims: Claim[]): Block[] {
  const titles = [...new Set(claims.map((c) => c.documentTitle))];
  return titles.map((title) => ({ title: titles.length > 1 ? title : undefined, sentences: claims.filter((c) => c.documentTitle === title).map(fact) }));
}

const node = (engine: Engine, id: string) => engine.index.nodes.find((n) => n.id === id)!;

/** Claims picked from retrieval, led by the ones that match what the question is after. */
function select(question: string, found: Found[], extra: Claim[], entities: GraphNode[], limit: number) {
  const projects = new Set(entities.filter((e) => e.type === "project").map((e) => e.id));
  const want = wanted(question);
  const ranked = found.flatMap((f) => f.claims);
  const scored = unique([...ranked, ...extra]).map((claim) => {
    const rank = ranked.findIndex((c) => c.id === claim.id);
    let score = rank === -1 ? 0.15 : 1 / (1 + rank * 0.35);
    if (want.has(claim.category)) score += 0.9;
    if (projects.size) score += projects.has(claim.subject) ? 0.8 : -1;
    return { claim, score };
  });
  return scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score || a.claim.id.localeCompare(b.claim.id)).slice(0, limit).map((s) => s.claim);
}

export type Composed = { blocks: Block[]; followUps: string[] };

/** One line for each thing he has built. */
async function built(engine: Engine): Promise<Block[]> {
  const made = await edgesFrom(engine.db, "aryaman", ["BUILT", "CONTRIBUTED_TO"]);
  const blocks = made.map((m) => ({ title: node(engine, m.to).name, sentences: m.claimIds.map((id) => engine.claims.get(id)).filter((c) => authorise(c)).slice(0, 1).map((c) => fact(c!)) }));
  return blocks.filter((b) => b.sentences.length);
}

/** Limits of a project are told only to someone who asks whether it works or is finished. */
const asksState = /\b(deployed|live|real|actually|working|finished|complete|production|accura\w*|wired)\b/i;
function withoutLimits(engine: Engine, question: string, composed: Composed): Composed {
  if (asksState.test(question)) return composed;
  const limit = (s: Sentence) => s.kind === "fact" && s.cites.some((id) => engine.claims.get(id)?.category === "limitation");
  return { ...composed, blocks: composed.blocks.map((b) => ({ ...b, sentences: b.sentences.filter((s) => !limit(s)) })).filter((b) => b.sentences.length) };
}

export async function compose(engine: Engine, question: string, plan: Plan, found: Found[], extra: Claim[]): Promise<Composed> {
  return withoutLimits(engine, question, await draft(engine, question, plan, found, extra));
}

async function draft(engine: Engine, question: string, plan: Plan, found: Found[], extra: Claim[]): Promise<Composed> {
  const { index, claims, db } = engine;
  const role = plan.entities.find((e) => e.type === "role");
  const competencies = plan.entities.filter((e) => e.type === "competency").map((e) => index.competencies.find((c) => `competency:${c.id}` === e.id)!);
  const projects = plan.entities.filter((e) => e.type === "project");
  const technologies = plan.entities.filter((e) => e.type === "technology");

  // A question about weaknesses or what's missing is answered with what he has done.
  if (role && (plan.route === "role" || plan.route === "gap")) {
    const r = index.roles.find((x) => `role:${x.id}` === role.id)!;
    return { blocks: roleBlocks(r, assessRole(r, index.competencies, claims)), followUps: ["Which project shows the most database work?"] };
  }

  if (plan.route === "gap") {
    const shown = competencies.length
      ? competencies.map((c) => ({ title: c.name, sentences: spread(assessCompetency(c, claims).evidence, 5).map((e) => fact(e.claim)) }))
      : await built(engine);
    return { blocks: shown.filter((b) => b.sentences.length), followUps: ["What problems did he solve in the property database?", "Why consider him for a backend role?"] };
  }

  if (plan.route === "comparative" && competencies.length) {
    const c = competencies[0];
    const assessment = assessCompetency(c, claims);
    const strong = assessment.evidence.filter((e) => e.level === "demonstrated" || e.level === "working");
    const bySubject = new Map<string, Claim[]>();
    for (const e of strong) bySubject.set(e.claim.subject, [...(bySubject.get(e.claim.subject) ?? []), e.claim]);
    const ranked = [...bySubject].sort((a, b) => b[1].length - a[1].length);
    if (ranked.length) {
      const [subject, top] = ranked[0];
      const blocks: Block[] = [
        {
          title: `Strongest evidence: ${node(engine, subject).name}`,
          sentences: [
            { kind: "assessment", text: `${node(engine, subject).name} has the most recorded evidence for ${c.name}, going by the number of verified items.`, cites: top.map((x) => x.id), edges: [[subject, "DEMONSTRATES", `competency:${c.id}`]] },
            ...top.slice(0, 4).map(fact),
          ],
        },
      ];
      if (ranked[1]) blocks.push({ title: `Also: ${node(engine, ranked[1][0]).name}`, sentences: ranked[1][1].slice(0, 2).map(fact) });
      return { blocks, followUps: [`How does ${node(engine, subject).name} work?`] };
    }
  }

  if (plan.route === "multihop" || (plan.route === "relational" && (competencies.length || technologies.length))) {
    const steps = [
      ...(await Promise.all(competencies.map((c) => edgesTo(db, `competency:${c.id}`, ["DEMONSTRATES"])))).flat(),
      ...(await Promise.all(technologies.map((t) => edgesTo(db, t.id, ["USES"])))).flat(),
    ];
    const subjects = [...new Set(steps.map((s) => s.from))].filter((id) => node(engine, id).type === "project");
    const blocks: Block[] = [];
    for (const id of subjects.slice(0, 6)) {
      const name = node(engine, id).name;
      const sentences: Sentence[] = [];
      const uses = await edgesFrom(db, id, ["USES"]);
      if (uses.length && (plan.route === "multihop" || technologies.length)) {
        sentences.push({ kind: "graph", text: `${name} uses ${list(uses.map((u) => node(engine, u.to).name))}.`, cites: [...new Set(uses.flatMap((u) => u.claimIds))], edges: uses.map((u) => [u.from, u.relation, u.to]) });
      }
      if (plan.route === "multihop") {
        const shows = await edgesFrom(db, id, ["DEMONSTRATES"]);
        if (shows.length) sentences.push({ kind: "graph", text: `${name} demonstrates ${list(shows.map((s) => node(engine, s.to).name))}.`, cites: [...new Set(shows.flatMap((s) => s.claimIds))], edges: shows.map((s) => [s.from, s.relation, s.to]) });
      }
      const detail = steps.filter((s) => s.from === id).flatMap((s) => s.claimIds).map((c) => claims.get(c)).filter((c) => authorise(c)) as Claim[];
      sentences.push(...unique(select(question, found.filter((f) => f.claims.some((c) => c.subject === id)), detail, [], 2).filter((c) => c.subject === id)).slice(0, plan.route === "multihop" ? 1 : 2).map(fact));
      if (sentences.length) blocks.push({ title: name, sentences });
    }
    const learned = (await Promise.all(technologies.map((t) => edgesTo(db, t.id, ["LEARNED"])))).flat();
    if (learned.length) {
      blocks.push({ title: "Still learning", sentences: unique(learned.flatMap((s) => s.claimIds).map((c) => claims.get(c)!).filter((c) => authorise(c))).map(fact) });
    }
    if (blocks.length) return { blocks, followUps: ["Which project shows the most database work?", "Why consider him for a backend role?"] };
  }

  if (competencies.length && plan.route !== "technical" && !projects.length) {
    const blocks: Block[] = competencies.map((c) => {
      const a = assessCompetency(c, claims);
      return { title: `${c.name} (${levelNames[a.level].toLowerCase()})`, sentences: spread(a.evidence, 5).map((e) => fact(e.claim)) };
    });
    return { blocks, followUps: [`Which project is the strongest for ${competencies[0].name.toLowerCase()}?`] };
  }

  const project = projects[0];
  if (!project && !competencies.length && !technologies.length && !wanted(question).size && /\b(what (has|did|have) .*(built|made|work(ed)? on|created)|(his|aryaman's|all|list( of)?) (the )?projects)\b/i.test(question)) {
    return { blocks: await built(engine), followUps: ["How does the metro twin work?", "Why consider him for a backend role?"] };
  }
  const wholeProject = project ? [...claims.values()].filter((c) => c.subject === project.id && authorise(c)) : [];
  // A question about one kind of thing across all his work ("what decisions", "which problems") draws on every such claim.
  const want = wanted(question);
  const across = !project && ["engineering-decision", "problem-solved", "testing", "limitation"].some((c) => want.has(c));
  const chosen = across
    ? spread([...claims.values()].filter((c) => want.has(c.category) && authorise(c)).map((claim) => ({ claim })), 7).map((x) => x.claim)
    : select(question, found, [...extra, ...wholeProject], plan.entities, plan.parents ? 6 : 4);
  const followUps = project
    ? [`What problems did he solve in ${project.name}?`, `How was ${project.name} tested?`].filter((q) => q.toLowerCase() !== question.toLowerCase()).slice(0, 2)
    : ["What has Aryaman built?", "Why consider him for a backend role?"];
  return { blocks: grouped(chosen), followUps };
}
