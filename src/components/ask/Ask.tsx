"use client";

import { ArrowUp, ArrowUpRight } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Answer, Citation, Sentence, Trace } from "@/rag/answer/types";
import { Go } from "../Go";
import { useStage } from "../Stage";
import css from "./Ask.module.scss";
import { suggested } from "./suggested";
// Answers to the buttons on the page, worked out when the site is built, so they show without a wait.
import ready from "@/rag/generated/ready.json";

type Line = Pick<Sentence, "kind" | "text" | "cites">;
type Exchange = {
  id: number;
  question: string;
  state: "loading" | "streaming" | "done" | "error";
  status?: Answer["status"];
  blocks: { title?: string; sentences: Line[] }[];
  citations: Citation[];
  followUps: string[];
  trace?: Trace;
  error?: string;
};

const STORE = "ask-history";
const MAX_KEPT = 12;

const standing: Record<string, string> = { VERIFIED: "Checked against code or files", USER_CONFIRMED: "Confirmed directly" };
const routes: Record<string, string> = {
  profile: "a question about him", project: "a question about one project", technical: "a how-it-works question", lookup: "a fact to look up",
  relational: "a question linking skills and projects", comparative: "a comparison", multihop: "a question with several steps", role: "a role-fit question", gap: "a question about what's missing",
};

export function Ask({ email, translated }: { email: string; translated: boolean }) {
  const { motion } = useStage();
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [announce, setAnnounce] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const next = useRef(1);
  const restored = useRef(false);

  // The conversation is kept for this tab only, so a visit to a project page doesn't lose it.
  // It is read after the page has loaded, because the server has no tab storage to render from.
  useEffect(() => {
    const id = setTimeout(() => {
      try {
        const saved = JSON.parse(sessionStorage.getItem(STORE) ?? "[]") as Exchange[];
        if (Array.isArray(saved) && saved.length) {
          next.current = Math.max(...saved.map((e) => e.id)) + 1;
          setExchanges((now) => (now.length ? now : saved));
        }
      } catch {}
      restored.current = true;
    });
    return () => clearTimeout(id);
  }, []);
  useEffect(() => {
    if (!restored.current) return;
    try {
      sessionStorage.setItem(STORE, JSON.stringify(exchanges.filter((e) => e.state === "done").slice(-MAX_KEPT)));
    } catch {}
  }, [exchanges]);

  // Wakes the service while the visitor is still typing.
  useEffect(() => {
    void fetch("/api/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: '{"warm":true}' }).catch(() => {});
  }, []);

  async function ask(text: string) {
    const asked = text.trim();
    if (!asked || busy) return;
    const id = next.current++;
    const previous = exchanges.at(-1)?.question;
    // Which claims the last answer rested on, so "what is the source?" and "verify that" have something to check.
    const cites = exchanges.at(-1)?.citations.map((c) => c.id);
    const update = (change: (e: Exchange) => Exchange) => setExchanges((all) => all.map((e) => (e.id === id ? change(e) : e)));
    setBusy(true);
    setQuestion("");
    setAnnounce("Looking through the evidence");
    setExchanges((all) => [...all, { id, question: asked, state: "loading" as const, blocks: [], citations: [], followUps: [] }].slice(-MAX_KEPT));
    requestAnimationFrame(() => document.getElementById(`q${id}`)?.scrollIntoView({ block: "start", behavior: motion ? "smooth" : "auto" }));
    // Own keys only: "constructor" is a word someone can type, not a stored answer.
    const known = Object.hasOwn(ready, asked) && (ready as unknown as Record<string, Pick<Exchange, "status" | "blocks" | "citations" | "followUps" | "trace">>)[asked];
    if (known) {
      update((e) => ({ ...e, ...known, state: "done" }));
      setAnnounce("Answer ready");
      setBusy(false);
      return;
    }
    try {
      const response = await fetch("/api/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: asked, previous, cites }), signal: AbortSignal.timeout(60_000) });
      if (!response.ok || !response.body) {
        const problem = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(problem?.error ?? "The question service isn't available right now.");
      }
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let rest = "";
      let ended = false;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        const lines = (rest + value).split("\n");
        rest = lines.pop()!;
        for (const line of lines.filter(Boolean)) {
          const event = JSON.parse(line);
          if (event.type === "start") update((e) => ({ ...e, state: "streaming", status: event.status }));
          else if (event.type === "sentence") {
            update((e) => {
              const blocks = e.blocks.slice();
              blocks[event.block] = { title: event.title, sentences: [...(blocks[event.block]?.sentences ?? []), event.sentence] };
              return { ...e, blocks };
            });
          } else if (event.type === "end") {
            ended = true;
            update((e) => ({ ...e, state: "done", citations: event.citations, followUps: event.followUps, trace: event.trace }));
          }
        }
      }
      if (!ended) throw new Error("The answer was cut off. Please ask again.");
      setAnnounce("Answer ready");
    } catch (error) {
      const message = error instanceof Error && error.name !== "TimeoutError" && error.name !== "TypeError" ? error.message : "The question service couldn't be reached.";
      update((e) => ({ ...e, state: "error", blocks: [], error: message }));
      setAnnounce(message);
    } finally {
      setBusy(false);
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void ask(question);
  };
  const clear = () => {
    setExchanges([]);
    setAnnounce("Conversation cleared");
    input.current?.focus();
  };
  const started = exchanges.length > 0;

  return (
    <div className={css.ask}>
      <header className={css.head}>
        <h1 tabIndex={-1}>Have a question about me?</h1>
        <p>Ask about my projects, skills or the roles I&apos;m aiming at. Answers come from notes I can back up, and you can open the evidence under each one. If something isn&apos;t in those notes, it says so.</p>
      </header>

      {started && (
        <ol className={css.talk}>
          {exchanges.map((e) => (
            <li key={e.id} id={`q${e.id}`} className={css.exchange}>
              <h2>{e.question}</h2>
              <Reply exchange={e} email={email} />
              {e.state === "done" && e === exchanges.at(-1) && e.followUps.length > 0 && (
                <ul className={css.chips} aria-label="Follow-up questions">
                  {e.followUps.map((q) => (
                    <li key={q}><button type="button" className="button ghost" onClick={() => ask(q)} disabled={busy}>{q}</button></li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>
      )}

      <form className={css.form} onSubmit={submit}>
        <label className="sr" htmlFor="question">Your question</label>
        <input ref={input} id="question" value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={500} placeholder="Ask about a project, a skill or a role" autoComplete="off" enterKeyHint="send" />
        <button type="submit" disabled={busy || !question.trim()} aria-label="Ask"><ArrowUp size={20} aria-hidden="true" /></button>
      </form>

      {!started ? (
        <ul className={css.chips} aria-label="Suggested questions">
          {suggested.map((q) => (
            <li key={q}><button type="button" className="button ghost" onClick={() => ask(q)}>{q}</button></li>
          ))}
        </ul>
      ) : (
        <p className={css.small}><button type="button" className="link ruled" onClick={clear} disabled={busy}>Clear conversation</button></p>
      )}
      <p className={css.small}>Please don&apos;t type personal details. Questions aren&apos;t saved on the server, and this conversation stays in your browser tab.{translated && " Questions in other languages are sent to Microsoft's translator."}</p>
      <noscript><p className={css.small}>Asking needs JavaScript. You can <a href={`mailto:${email}`}>email me</a> instead.</p></noscript>
      <p className="sr" role="status">{announce}</p>
    </div>
  );
}

function Reply({ exchange: e, email }: { exchange: Exchange; email: string }) {
  const { motion } = useStage();
  const number = new Map(e.citations.map((c, i) => [c.id, i + 1]));
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState("");
  const show = (id: string) => {
    setOpen(true);
    setFocus(id);
    requestAnimationFrame(() => document.getElementById(`e${e.id}-${id}`)?.scrollIntoView({ block: "nearest", behavior: motion ? "smooth" : "auto" }));
  };

  if (e.state === "loading") return <p className={css.wait}>Looking through the evidence</p>;
  if (e.state === "error") {
    return (
      <div className={css.answer}>
        <p>{e.error}</p>
        <p className={css.fallback}>
          The work is still here to read: <Go href="/#work" className="link ruled">see the projects</Go> or <a className="link ruled" href={`mailto:${email}`}>email me</a>.
        </p>
      </div>
    );
  }
  return (
    <div className={css.answer}>
      {e.blocks.map((block, i) => (
        <section key={i}>
          {block.title && <h3>{block.title}</h3>}
          {block.sentences.map((s, j) => (
            <p key={j}>
              {s.text}
              {/* Long relationship sentences can rest on many claims; the first few are enough to open. */}
              {s.cites.slice(0, 3).map((id) => number.has(id) && (
                <button key={id} type="button" className={css.mark} onClick={() => show(id)} aria-label={`Show evidence ${number.get(id)}`}>{number.get(id)}</button>
              ))}
            </p>
          ))}
        </section>
      ))}

      {e.state === "done" && e.citations.length > 0 && (
        <details className={css.why} open={open} onToggle={(ev) => setOpen(ev.currentTarget.open)}>
          <summary>Why this answer ({e.citations.length} {e.citations.length === 1 ? "source" : "sources"})</summary>
          {e.trace && (
            <p className={css.how}>
              Read as {routes[e.trace.route] ?? "a question"}. Searched by {e.trace.strategies.filter((s) => !s.includes("chunking")).join(", ") || "record lookup"}. {e.trace.verification.checked} {e.trace.verification.checked === 1 ? "sentence" : "sentences"} checked
              {e.trace.verification.removed ? `, ${e.trace.verification.removed} removed` : ""}.
            </p>
          )}
          <ol className={css.sources}>
            {e.citations.map((c, i) => (
              <li key={c.id} id={`e${e.id}-${c.id}`} data-focus={focus === c.id || undefined}>
                <span className={css.number}>{i + 1}</span>
                <div>
                  <p>{c.text}</p>
                  <p className={css.meta}>{c.document}, {c.date}. {standing[c.status] ?? c.status}.</p>
                  <ul>
                    {c.evidence.map((v, k) => (
                      <li key={k} className={css.meta}>
                        {v.source}: <span className={css.path}>{v.path}</span>
                        {v.url && <> <a href={v.url} rel="noopener" className={css.out}>Open <ArrowUpRight size={12} aria-hidden="true" /></a></>}
                      </li>
                    ))}
                  </ul>
                  {c.page && <Go href={c.page} className={css.out}>Read about it <ArrowUpRight size={12} aria-hidden="true" /></Go>}
                </div>
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}
