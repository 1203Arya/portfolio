import Image from "next/image";
import type { ReactNode } from "react";
import { journey, person, skills } from "@/content/site";
import { project } from "@/content/projects";
import { Go, Out } from "../Go";
import { Shot } from "../Shot";
import { Still } from "../Still";
import { CopyEmail } from "./CopyEmail";
import { GateButtons } from "./GateButtons";
import css from "./Home.module.scss";
import { HomeMotion } from "./HomeMotion";
import { Network } from "./Network";
import { Statements } from "./Statements";
import { Team } from "./Team";
import { Zoom } from "./Zoom";

function Strip({ slug, right, children }: { slug: string; right?: boolean; children?: ReactNode }) {
  const p = project(slug)!;
  return (
    <div className={css.strip} data-strip="" data-right={right || undefined}>
      <div data-quiet="">
        <h3>{p.name}</h3>
        <p className={css.meta}>{p.when}. {p.team}.</p>
        <p className={css.copy}>{p.copy}</p>
        <Go href={`/work/${slug}`} className="link ruled">Read the full story<span className="sr"> of {p.name}</span></Go>
      </div>
      {children}
    </div>
  );
}

export function Home() {
  return (
    <main id="main">
      <HomeMotion />

      {/* 1. Surface */}
      <div className={css.opening}>
        <section className={css.hero} data-hero="" aria-label="Introduction">
          <div className={css.field} data-field="">
            <h1 className={css.name} tabIndex={-1}>
              <span data-name="">Aryaman</span> <span className="sr">Sharma</span>
            </h1>
          </div>
          <p className={css.role}>{person.role}</p>
        </section>

        {/* 2. Going under */}
        <section className={css.under} data-under="" data-scene="under" aria-labelledby="under-title">
          <div className={css.pin}>
            <div className={`${css.frame} ${css.underFrame}`} data-frame="">
              <div className={css.underText}>
                <h2 id="under-title" className={css.headline} data-quiet="">
                  {person.headline.map((l) => <span key={l}>{l} </span>)}
                </h2>
                <p className={`${css.cue} cue-out`} aria-hidden="true">Scroll to go under</p>
                <p className={css.intro} data-intro="" data-quiet="">{person.intro}</p>
              </div>
              <div className={css.rope} data-stage=""><Still name="fall" /></div>
            </div>
          </div>
        </section>
      </div>

      {/* 3. The slow query */}
      <section id="work" className={css.scene} data-under="" data-scene="query" data-menu="Work" aria-labelledby="query-title">
        <div className={css.pin} style={{ "--screens": 3.4 } as React.CSSProperties}>
          <div className={`${css.frame} ${css.queryFrame}`} data-frame="">
            <h2 id="query-title" className="sr">One query, from 9,226.7 to 6.3 milliseconds</h2>
            <div className={css.figures} data-quiet="">
              <p className={css.before}><b>9,226.7</b><span>milliseconds before</span></p>
              <p className={css.after}><b>6.3</b><span>milliseconds after</span></p>
              <p className={css.live} aria-hidden="true"><b data-number="">9,226.7</b><span data-unit="">milliseconds before</span></p>
              <p className={css.aside}>All 30 benchmark queries, drawn to one scale. Marks are at least 2 px wide so that you can see the short ones.</p>
            </div>
            <div className={css.bars} data-stage="">
              <Still name="queries" />
              <p className={css.ghost} style={{ top: `${(18.5 / 30) * 100}%` }} data-ghost="">Where it was before.</p>
              <p className={css.slower} style={{ top: `${(24.5 / 30) * 100}%` }} data-slower=""><span>This read got slower:</span> 46 ms to 87 ms</p>
              <p className={css.slower} style={{ top: `${(28.5 / 30) * 100}%` }} data-slower="" data-wide=""><span>This bulk update got slower:</span> 65 ms to 547 ms</p>
            </div>
            <div className={css.scale} data-quiet="">
              <Zoom />
              <p>Team coursework, four people. The optimisation was my part. A few others slowed by about 2 ms or less.</p>
            </div>
          </div>
        </div>
        <Strip slug="property-search-database" right />
      </section>

      {/* 4. The gate */}
      <section className={css.scene} data-under="" data-scene="gate" aria-labelledby="gate-title">
        <div className={css.pin} style={{ "--screens": 2.4 } as React.CSSProperties}>
          <div className={`${css.frame} ${css.gateFrame}`} data-frame="">
            <h2 id="gate-title" className={css.headline} data-lines="" data-quiet="">It waits for my&nbsp;answer.</h2>
            <div className={css.gateStage} data-stage="">
              <Still name="gate" />
              <div className={css.phone} data-phone="">
                <Image src="/images/work/desktop-control-03-queue.webp" alt="Desktop Control on a phone, with three requests waiting for an answer" width={1170} height={2364} sizes="(min-width: 1024px) 300px, 45vw" />
              </div>
            </div>
            <GateButtons />
          </div>
        </div>
        <Strip slug="desktop-control" />
      </section>

      {/* 5. The metro */}
      <section className={css.scene} data-under="" data-scene="metro" aria-labelledby="metro-title">
        <div className={css.pin} style={{ "--screens": 2.6 } as React.CSSProperties}>
          <div className={`${css.frame} ${css.metroFrame}`} data-frame="">
            <h2 id="metro-title" className={css.headline} data-lines="" data-quiet="">A whole metro, running on a&nbsp;laptop.</h2>
            <Network><Still name="metro" /></Network>
            <p className={css.notice} data-quiet="">Simulated. Independent student project, not affiliated with DMRC.</p>
          </div>
        </div>
        <Strip slug="delhi-metro-digital-twin">
          <Shot src="/images/work/metro-01-live-map.webp" alt="Map of Delhi with coloured metro lines and markers for simulated trains" caption="Simulated trains, not live metro data. Map © OpenStreetMap contributors, © CARTO." sizes="(min-width: 1024px) 50vw, 92vw" />
        </Strip>
      </section>

      {/* 6. Four strands */}
      <section className={css.scene} data-scene="team" aria-labelledby="team-title">
        <div className={css.pin} style={{ "--screens": 2 } as React.CSSProperties}>
          <div className={`${css.frame} ${css.teamFrame}`} data-frame="">
            <h2 id="team-title" className={css.headline} data-lines="" data-quiet="">Four people, one app.</h2>
            <Team><Still name="weave" /></Team>
            <div className={css.app} data-app="">
              <Shot src="/images/work/hppning-01-home.webp" alt="Hppning home page, with sample events beside the headline" caption="Hppning, November 2026. Sample events." sizes="(min-width: 1024px) 52vw, 92vw" />
            </div>
          </div>
        </div>
        <Strip slug="hppning" right>
          <Shot src="/images/work/hppning-08-registrations.webp" alt="My registrations page, listing events the user has registered for" caption="My registrations, the page I built. Sample events." sizes="(min-width: 1024px) 50vw, 92vw" />
        </Strip>
      </section>

      {/* 7. How I work */}
      <section id="how" className={css.plain} data-scene="how" data-menu="How I work" aria-labelledby="how-title">
        <h2 id="how-title" className={css.headline} data-lines="" data-quiet="">How I work</h2>
        <Statements />
        <div className={css.skills}>
          {skills.map((s) => (
            <div key={s.group}>
              <h3>{s.group}</h3>
              <ul>{s.items.map((i) => <li key={i}>{i}</li>)}</ul>
            </div>
          ))}
        </div>
      </section>

      {/* 8. Journey */}
      <section id="journey" className={css.plain} data-scene="journey" data-menu="Journey" aria-labelledby="journey-title">
        <h2 id="journey-title" className={css.headline} data-lines="" data-quiet="">Journey</h2>
        <ol className={css.journey} data-spine="">
          {journey.map((j) => (
            <li key={j.what} data-entry="">
              <p className={css.when}>{j.when}</p>
              <h3>{j.what}</h3>
              <p>{j.text}</p>
              {j.shot && <Shot {...j.shot} sizes="(min-width: 1024px) 420px, 80vw" />}
            </li>
          ))}
        </ol>
      </section>

      {/* 9. Contact */}
      <section id="contact" className={css.contact} data-scene="contact" data-menu="Contact" aria-labelledby="contact-title">
        <div className={css.gather}><Still name="gather" /></div>
        <h2 id="contact-title" className={css.headline} data-lines="" data-quiet="">Say hello.</h2>
        <p className={css.email} data-quiet=""><a href={`mailto:${person.email}`} data-email="">{person.email.split("@")[0]}<wbr />@{person.email.split("@")[1]}</a></p>
        <div className={css.reach} data-quiet="">
          <CopyEmail />
          <Out href={person.github}>GitHub</Out>
          <Out href={person.linkedin}>LinkedIn</Out>
        </div>
      </section>
    </main>
  );
}
