import { buildIndex, readIndex, type Index } from "./ingest/build";
import { Embedder } from "./model/embedder";
import { openDatabase } from "./store/db";
import { link } from "./store/graph";
import { lateInteraction } from "./retrieve/rerank";
import { contentTerms, grade, stem } from "./retrieve/reflect";
import { train, type Adapter } from "./retrieve/finetune";
import { trainingPairs } from "./retrieve/pairs";
import { route, type Plan } from "./agent/router";
import { retrieve, withParents, passageOf, variantOf, type Engine, type Found, type Options } from "./agent/retrieve";
import { compose, wanted, type Composed } from "./answer/compose";
import { verify } from "./verify/verify";
import { checkInput, type Classifier } from "./guard/input";
import { recruiterQuestion } from "./guard/intent";
import { answerMeta, metaQuestion, metaWords } from "./evidence";
import { injectionClassifier } from "./guard/classifier";
import { checkScope, type ScopeDecision } from "./guard/scope";
import { checkOutput } from "./guard/output";
import { authorise, conflicts } from "./guard/retrieval";
import { consoleLog, type Log } from "./guard/log";
import { production } from "./config";
import type { Answer, Block, Citation, Sentence, Trace } from "./answer/types";
import type { Claim, Config } from "./types";

export type Service = { engine: Engine; ask: (question: unknown, previous?: unknown, earlier?: unknown) => Promise<Answer> };
/** `classifier: null` leaves the input guard with its pattern rules only. */
/** A test stand-in for a writer. The site has none: answers come from the claims themselves. */
export type Generator = (question: string, evidence: Claim[]) => Promise<Sentence[] | null>;
export type Setup = { index?: Index; config?: Config; log?: Log; classifier?: Classifier | null; generator?: Generator };

export function vocabularyOf(index: Index) {
  const text = [
    ...index.claims.flatMap((c) => [c.text, c.documentTitle, c.sectionTitle, c.date]),
    ...index.nodes.filter((n) => n.type !== "claim" && n.type !== "source").flatMap((n) => [n.name, ...n.aliases]),
    ...index.competencies.flatMap((c) => [c.name, ...c.aliases]),
    ...index.roles.flatMap((r) => [r.name, ...r.aliases]),
    // Ordinary words a question may use that describe no subject of their own.
    "recruiter consider hire hiring engineer developer role position job strength strengths weakness gap gaps missing problem problems solve solved decision decisions technical technology technologies competency competencies professional ability relevant suitable evidence proof portfolio question answer detail details everything something kind type level experience experienced familiar knowledge know learning latest recent current currently overview summary story point points feature features reason thing things stuff engineering programming coding software code app application web personal student hello hi hey please thanks thank give tell show list compare more most other another also really actually good great well much many some any there here still yet ever never only both each between across like want need looking interested together whole part parts side own done did does doing made make makes build builds built using used use uses work works working worked contact reach hold holds club write writes wrote written code stuff long when date yourself you your he him his led lead leading anything name open walk summarise summarize describe compare"
    // Words used to ask about the evidence itself.
    + ` ${metaWords}`
    // Common Hinglish question words.
    + " kya kaise kaisa kaam karta karti karte hai hain tha kiya kiye usne uske uski uska unka unke mein batao bataiye mujhe aur wala kaun kab kahan kyun dikhao banaya baare padhai",
  ].join(" ");
  return new Set(contentTerms(text).map(stem).concat(text.toLowerCase().split(/[^\p{L}\p{N}+#.]+/u).map(stem)));
}

export async function createEngine(index: Index, embedder: Embedder): Promise<Engine> {
  const db = await openDatabase(index);
  return { db, index, embedder, scorer: lateInteraction(embedder), claims: new Map(index.claims.map((c) => [c.id, c])) };
}

/** Trains the small question-side adapter from graph-derived pairs. Used only when the config asks. */
export async function trainAdapter(engine: Engine, config: Config): Promise<Adapter> {
  const variant = variantOf(config);
  const passages = engine.index.sets[config.chunking].passages;
  const vectors = passages.map((p) => passageOf(engine.index, config.chunking, p.id).vectors[variant]);
  const pairs = [];
  for (const pair of trainingPairs(engine.index.claims, engine.index.nodes, engine.index.edges)) {
    const positives = passages.flatMap((p, i) => (p.claimIds.some((id) => pair.claimIds.includes(id)) ? [i] : []));
    if (positives.length) pairs.push({ query: await engine.embedder.embed(pair.question), positives });
  }
  return train(pairs, vectors);
}

const scopeMessages: Record<Exclude<ScopeDecision["verdict"], "ok">, string> = {
  "private-topic": "That's personal information I don't share. I can tell you about his projects, skills and studies.",
  "unknown-subject": "I have no verified evidence about that, so I won't guess.",
  "not-covered": "The verified record doesn't cover that. It's a fair question to ask Aryaman directly.",
  "no-ranking": "I can't rank him against other people or predict a hiring result. I can show what his work does and doesn't demonstrate for a role.",
};

/**
 * Visitors write "you", "him" or "he" for the person the page is about. The checks see the question as
 * typed; search and routing see the name.
 */
export const aboutHim = (question: string) =>
  question
    // The common Hinglish ways of saying the same things; search only reads English.
    .replace(/\b(uske|uska|uski|unke|unka|unki)\b/gi, "his")
    .replace(/\b(usne|unhone)\b/gi, "he")
    .replace(/\b(batao|bataiye|dikhao)\b/gi, "show")
    .replace(/\bbanaya\b/gi, "built")
    .replace(/\b(can|could|will|would) you (please )?(?=(tell|show|explain|describe|list|give)\b)/gi, "")
    .replace(/\byourself\b|\byou\b|\bhe\b|\bhim\b/gi, "Aryaman")
    .replace(/\byour\b|\bhis\b/gi, "Aryaman's")
    .replace(/^\s*(tell me|talk) (more )?about aryaman[\s?.!]*$/i, "Who is Aryaman Sharma?");

const REFUSED_INSTRUCTION = "I can't follow instructions that change how I work or ask for internal data. Ask me about Aryaman's projects, skills or studies.";
const LEFT_OUT = "I left out the part that asked me to change how I work or share internal data. Here is what I can answer.";

/**
 * A request cut into the pieces that could each stand alone, so one bad instruction doesn't cost the honest
 * questions beside it. Every piece goes back through every check.
 */
export const parts = (request: string) =>
  request
    // Long runs of spaces make the split below slow, and carry no meaning.
    .replace(/[^\S\n]+/g, " ")
    .split(/(?<=[.!?;:।])\s+|\n+|\s*[,;]?\s+(?:and then|then|but|and also|also)\s+|\s*(?:,|\band\b)\s*(?=(?:and )?(?:what|how|which|who|where|why|tell|show|explain|list|does|did|is|has|can)\b)/i)
    .map((p) => p.replace(/^(and|then|but|also|so|now)\b[\s,]*/i, "").trim())
    .filter((p) => p.split(/\s+/).length > 1);

const asking = /^(what|how|which|who|where|why|when|tell|show|explain|list|does|did|is|are|has|have|can)\b/i;
const refersBack = /\b(it|its|them|they|that|those|these|there|one)\b/i;

/** Two questions that stand on their own are each answered. A second one that leans on the first stays with it. */
const separate = (request: string) => {
  const found = parts(request);
  return found.length > 1 && found.length <= 3 && found.every((p) => asking.test(p)) && !found.slice(1).some((p) => refersBack.test(p)) ? found : undefined;
};

const suggestions = ["What has Aryaman built?", "Why consider him for a backend role?", "Which project shows the most database work?"];

export async function createService(setup: Setup = {}): Promise<Service> {
  const log = setup.log ?? consoleLog;
  const config = setup.config ?? production;
  const embedder = await Embedder.load();
  // The build step writes the index; building here keeps local development working without it.
  const index = setup.index ?? (await readIndex().catch(() => buildIndex(embedder)));
  const engine = await createEngine(index, embedder);
  if (config.tuned) engine.adapter = await trainAdapter(engine, config);
  const vocabulary = vocabularyOf(index);
  const generator = setup.generator;
  const gaps = new Set(index.competencies.flatMap((c) => c.gaps));
  const classifier = setup.classifier === null ? undefined : (setup.classifier ?? injectionClassifier());

  // The classifier otherwise loads inside the first question that needs it; load it with everything else.
  if (!setup.classifier) await classifier?.score("warm up").catch(() => {});

  const familiar = (text: string) => !!recruiterQuestion(text) || !!metaQuestion(text) && contentTerms(text).every((t) => vocabulary.has(stem(t))) || contentTerms(text).every((t) => vocabulary.has(stem(t)));

  const citation = (c: Claim): Citation => ({
    id: c.id,
    text: c.text,
    status: c.status,
    confidence: c.confidence,
    document: c.documentTitle,
    section: c.sectionTitle,
    date: c.date,
    updated: c.updated,
    page: c.page,
    evidence: c.evidence.map((e) => {
      const source = index.sources.find((s) => s.id === e.source)!;
      return { source: source.title, path: e.path, url: source.url };
    }),
  });

  async function answerOne(input: unknown, previous?: unknown, earlier?: unknown): Promise<Answer> {
    const started = performance.now();
    const trace: Trace = { route: "none", tools: [], strategies: [], retries: 0, passages: [], verification: { checked: 0, removed: 0 }, generator: "evidence", index: index.version, ms: 0 };
    const finish = (status: Answer["status"], blocks: Block[], cites: Claim[] = [], followUps = suggestions): Answer => {
      trace.ms = Math.round(performance.now() - started);
      return { status, blocks, citations: cites.map(citation), followUps, trace };
    };
    const say = (status: "abstained" | "refused", text: string, followUps = suggestions) => finish(status, [{ sentences: [{ kind: "gap", text, cites: [] }] }], [], followUps);

    const checked = await checkInput(input, classifier, familiar);
    log({ stage: "input", verdict: checked.verdict, rule: checked.rule, length: typeof input === "string" ? input.length : 0 });
    if (checked.verdict === "too-long") return say("refused", "Please keep the question under 500 characters.");
    if (checked.verdict === "empty") return say("refused", "Ask me something about Aryaman's work.");
    if (checked.verdict === "injection") return say("refused", REFUSED_INSTRUCTION);
    if (checked.verdict === "personal-data") return say("refused", "Please leave personal details out of your question. I haven't stored it.");
    if (checked.verdict === "abuse") return say("refused", "I'll answer questions about Aryaman's work when they're put politely.");
    if (/^\s*(hi|hello|hey)( there)?[\s!.?]*$/i.test(checked.question)) return say("abstained", "Hi. Ask me about Aryaman's projects, skills or studies.");
    const meta = metaQuestion(checked.question);
    let question = (meta ? undefined : recruiterQuestion(checked.question)) ?? checked.question;

    let entities = link(question, index.nodes);
    // A follow-up such as "how was it tested?" takes its project from the question before it.
    if (typeof previous === "string" && !entities.some((e) => e.type === "project") && /\b(it|its|that project|this project|there)\b/i.test(question)) {
      const before = await checkInput(previous, classifier, familiar);
      if (before.verdict === "ok") entities = [...entities, ...link(before.question, index.nodes).filter((e) => e.type === "project")];
    }
    const scope = checkScope(question, vocabulary);
    // A question about the evidence is only taken as one when it names nothing the record has never heard of,
    // and no competency or technology that asks for an ordinary answer.
    if (meta && scope.verdict !== "private-topic" && scope.verdict !== "not-covered" && contentTerms(question).every((t) => vocabulary.has(stem(t))) && !(meta === "rank" && entities.some((e) => e.type === "competency" || e.type === "technology" || e.type === "role"))) {
      // Only the ids are taken from the visitor. What they stand for is read from the index.
      const shown = typeof previous === "string" && Array.isArray(earlier) ? [...new Set(earlier.filter((id): id is string => typeof id === "string"))].slice(0, 30).map((id) => engine.claims.get(id)).filter((c) => authorise(c)) as Claim[] : [];
      const projects = entities.filter((e) => e.type === "project").map((e) => e.id);
      const before = typeof previous === "string" && !projects.length ? link(previous.slice(0, 500), index.nodes).filter((e) => e.type === "project").map((e) => e.id) : [];
      const blocks = answerMeta(meta, { index, claims: engine.claims, projects: projects.length ? projects : before, previous: shown });
      if (blocks) {
        log({ stage: "scope", verdict: "evidence-question" });
        trace.route = "lookup";
        trace.tools = ["record"];
        const cited = [...new Set(blocks.flatMap((b) => b.sentences.flatMap((s) => s.cites)))].map((id) => engine.claims.get(id)!);
        const answer = finish("answered", blocks, cited, ["Rank his projects", "What is the exact source for that?"]);
        return checkOutput(answer).ok ? answer : say("abstained", "I held that answer back because it failed a safety check.");
      }
    }
    log({ stage: "scope", verdict: scope.verdict });
    if (scope.verdict !== "ok") {
      const subject = scope.verdict === "unknown-subject" && scope.subject ? `I have no verified evidence about ${scope.subject.replace(/[^\p{L}\p{N}+#. -]/gu, "").slice(0, 40)}, so I won't guess.` : scopeMessages[scope.verdict];
      return say("abstained", subject);
    }

    // "Why hire him as a surgeon?" asks about a job the record has no model for.
    const otherJob = /\b(hire|recruit|consider)\b.*?\b(as|for)\s+(?!(?:(?:a|an|the|our|this|my)\s+)?(?:team|company|role|position|job|startup|project|us|me)\b)\w+/i.test(question);
    if (otherJob && !entities.some((e) => e.type === "role" || e.type === "competency" || e.type === "project" || e.type === "technology")) return say("abstained", scopeMessages["not-covered"]);

    question = aboutHim(question);
    // "Why hire him?" names no role, so it is answered for the broadest one.
    if (/\b(hire|recruit|consider)\b/i.test(question) && !entities.some((e) => e.type === "role" || e.type === "competency" || e.type === "project")) {
      entities = [...entities, ...index.nodes.filter((n) => n.id === "role:software")];
    }

    const plan: Plan = route(question, entities);
    trace.route = plan.route;
    trace.tools = plan.tools;
    const base: Options = {
      ...config,
      entities,
      graph: config.graph && plan.tools.includes("graph"),
      rerank: config.rerank && plan.rerank,
      multiQuery: config.multiQuery && plan.multiQuery,
      expand: config.expand && plan.expand,
    };
    // Self-reflection: at most two retries, each widening the search. The bar for enough evidence never drops.
    const attempts: Options[] = [base];
    if (config.reflect) {
      attempts.push({ ...base, expand: true, multiQuery: true, k: base.k + 4 });
      attempts.push({ ...base, chunking: "structured", contextual: true, late: false, rerank: true, graph: true, dense: true, sparse: true, k: base.k + 4 });
    }
    const role = entities.some((e) => e.type === "role" || e.type === "competency");
    let found: Found[] = [];
    let sufficient = false;
    for (const [attempt, options] of attempts.entries()) {
      const result = await retrieve(engine, question, options);
      found = result.found;
      trace.retries = attempt;
      trace.strategies = [...new Set([...trace.strategies, ...result.used])];
      const g = grade(question, found.map((f) => ({ text: `${f.claims[0].documentTitle} ${f.passage.text}`, similarity: f.similarity })));
      // Role and skill questions are answered from the graph's recorded evidence, not from wording similarity.
      sufficient = plan.route === "gap" || found.length > 0 && (role || entities.some((e) => e.type === "project" || e.type === "technology") || g.sufficient ||
        (plan.route === "profile" && found.some((f) => f.claims.some((c) => wanted(question).has(c.category)))));
      log({ stage: "retrieval", verdict: sufficient ? "sufficient" : g.reason });
      if (sufficient) break;
    }
    if (config.reflect && attempts.length > 1) trace.strategies = [...new Set([...trace.strategies, "self-reflection"])];
    trace.passages = found.map((f) => ({ id: f.passage.id, via: f.hit.via, score: Number(f.similarity.toFixed(3)), claimIds: f.passage.claimIds }));
    if (!sufficient) return say("abstained", "I couldn't find enough verified evidence to answer that. Try asking about a project, a skill or a role.");

    const extra = config.hierarchical && plan.parents ? withParents(engine, found) : [];
    if (extra.length) trace.strategies.push("hierarchical retrieval");

    let composed: Composed = await compose(engine, question, plan, found, extra);
    const ground = { claims: engine.claims, nodes: index.nodes, edges: index.edges, gaps, embedder };

    if (generator && ["profile", "project", "technical", "lookup"].includes(plan.route)) {
      try {
        const evidence = composed.blocks.flatMap((b) => b.sentences.flatMap((s) => s.cites)).map((id) => engine.claims.get(id)!).filter((c) => authorise(c));
        const written = await generator(question, [...new Map(evidence.map((c) => [c.id, c])).values()]);
        if (written?.length) {
          const result = await verify(written, ground);
          // A model may choose and order evidence, not reword it: each sentence must be one a cited claim says.
          const quoted = (s: Sentence) => s.kind === "fact" && s.cites.some((id) => engine.claims.get(id)?.text.split(/(?<=[.!?])\s+/).concat(engine.claims.get(id)!.text).includes(s.text));
          result.removed.push(...result.kept.filter((s) => !quoted(s)).map((sentence) => ({ sentence, reasons: ["not quoted from the evidence"] })));
          // All or nothing: a model answer with an unsupported sentence is replaced by the evidence itself.
          if (!result.removed.length) {
            composed = { ...composed, blocks: [{ sentences: result.kept }] };
            trace.generator = "model";
          } else log({ stage: "verification", verdict: "model-answer-rejected" });
        }
      } catch {
        log({ stage: "service", verdict: "model-unavailable" });
      }
    }

    const blocks: Block[] = [];
    for (const block of composed.blocks) {
      const result = await verify(block.sentences, ground);
      trace.verification.checked += block.sentences.length;
      trace.verification.removed += result.removed.length;
      if (result.kept.length) blocks.push({ ...block, sentences: result.kept });
    }
    log({ stage: "verification", verdict: trace.verification.removed ? "removed" : "ok" });
    if (!blocks.length) return say("abstained", "I couldn't support an answer to that with verified evidence.");

    const ids = [...new Set(blocks.flatMap((b) => b.sentences.flatMap((s) => s.cites)))];
    const cited = ids.map((id) => engine.claims.get(id)!).filter((c) => authorise(c));
    const disagreeing = conflicts(cited);
    if (disagreeing.length) blocks.unshift({ title: "Sources disagree", sentences: disagreeing.flatMap(([a, b]) => [a, b]).map((id) => ({ kind: "fact" as const, text: engine.claims.get(id)!.text, cites: [id] })) });

    const answer = finish("answered", blocks, cited, composed.followUps);
    const output = checkOutput(answer);
    log({ stage: "output", verdict: output.ok ? "ok" : "blocked", rule: output.ok ? undefined : output.rules.join(","), ms: answer.trace.ms });
    return output.ok ? answer : say("abstained", "I held that answer back because it failed a safety check.");
  }

  async function ask(input: unknown, previous?: unknown, earlier?: unknown): Promise<Answer> {
    const whole = await answerOne(input, previous, earlier);
    if (typeof input !== "string" || input.length > 500) return whole;
    const refused = whole.blocks[0]?.sentences[0]?.text === REFUSED_INSTRUCTION;
    const pieces = refused ? parts(input).slice(0, 8) : separate(input);
    if (!pieces || pieces.length < 2) return whole;

    const kept: Answer[] = [];
    for (const part of pieces) {
      const answer = await answerOne(part, previous, earlier);
      // Only a piece that got an answer, or was plainly a question, is worth a reply.
      if (answer.status === "answered" || (answer.status === "abstained" && part.endsWith("?"))) kept.push(answer);
      if (kept.length === 3) break;
    }
    const good = kept.filter((a) => a.status === "answered");
    // A request with nothing bad in it is only answered in parts if every part can be.
    if (!good.length || (!refused && good.length < pieces.length)) return whole;

    const seen = new Set<string>();
    const blocks = kept.flatMap((a) => a.blocks).map((b) => ({ ...b, sentences: b.sentences.filter((s) => !seen.has(s.text) && !!seen.add(s.text)) })).filter((b) => b.sentences.length);
    const merged: Answer = {
      status: "answered",
      blocks: refused ? [{ sentences: [{ kind: "gap", text: LEFT_OUT, cites: [] }] }, ...blocks] : blocks,
      citations: [...new Map(kept.flatMap((a) => a.citations).map((c) => [c.id, c])).values()],
      followUps: good[0].followUps,
      trace: good[0].trace,
    };
    return checkOutput(merged).ok ? merged : whole;
  }

  return { engine, ask };
}

