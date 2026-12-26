import { projects, type Project } from "@/content/projects";
import { Go, Out } from "../Go";
import { Shot } from "../Shot";
import { Still } from "../Still";
import css from "./CaseStudy.module.scss";
import { CaseMotion } from "./CaseMotion";
import { Contents } from "./Contents";

export function CaseStudy({ project: p }: { project: Project }) {
  const next = projects[(projects.indexOf(p) + 1) % projects.length];
  return (
    <main id="main" className={css.page}>
      <CaseMotion slug={p.slug} />
      <header className={css.top}>
        <h1 tabIndex={-1}>{p.name}</h1>
        <p className={css.headline}>{p.headline}</p>
        <div className={css.drawing} data-drawing=""><Still name={p.still} /></div>
        {p.drawn && <p className={css.drawn}>{p.drawn}</p>}
        <dl className={css.facts}>
          <div><dt>When</dt><dd>{p.when}</dd></div>
          <div><dt>Who</dt><dd>{p.team}</dd></div>
          <div><dt>Built with</dt><dd>{p.stack.join(", ")}</dd></div>
          {p.repo && <div><dt>Code</dt><dd><Out href={p.repo}>GitHub</Out></dd></div>}
        </dl>
        {p.notice && <p className={css.notice}>{p.notice}</p>}
      </header>
      <div className={css.body}>
        <Contents items={p.sections.map(({ id, title }) => ({ id, title }))} />
        <article className={css.article}>
          {p.sections.map((s) => (
            <section key={s.id} id={s.id} data-part="">
              <h2>{s.title}</h2>
              {s.body.map((t) => <p key={t}>{t}</p>)}
              {s.figures && (
                <div className={css.figures} data-pair={s.pair || undefined} data-phones={s.figures[0].phone || undefined} {...(s.figures[0].phone && { tabIndex: 0, role: "group", "aria-label": "Screenshots" })}>
                  {s.figures.map((f) => (
                    <Shot key={f.src} {...f} sizes={f.phone ? "(min-width: 640px) 240px, 60vw" : s.pair ? "(min-width: 1024px) 40vw, 92vw" : "(min-width: 1024px) 62vw, 92vw"} />
                  ))}
                </div>
              )}
            </section>
          ))}
        </article>
      </div>
      <nav className={css.next} aria-label="Next project">
        <p>Next</p>
        <Go href={`/work/${next.slug}`}>{next.name}</Go>
      </nav>
    </main>
  );
}
