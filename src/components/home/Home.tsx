import { ArrowDown, ArrowRight, ArrowUpRight } from "lucide-react";
import Image from "next/image";
import type { CSSProperties, ReactNode } from "react";
import { project } from "@/content/projects";
import { journey, person, skills } from "@/content/site";
import { Go, Out } from "../Go";
import { MotionSwitch } from "../MotionSwitch";
import { Builds } from "./Builds";
import { CopyEmail } from "./CopyEmail";
import { Gate } from "./Gate";
import css from "./Home.module.scss";
import { HomeMotion } from "./HomeMotion";
import { Network } from "./Network";
import { Portrait } from "./Portrait";
import { Practice } from "./Practice";
import { Queries } from "./Queries";
import { Statements } from "./Statements";

const Letters = ({ word, side }: { word: string; side: "left" | "right" }) => (
  <>
    <span className="sr">{word}</span>
    <span aria-hidden="true" className={css.word} data-name={side}>
      {[...word].map((c, i) => <i key={i} style={{ "--i": side === "left" ? word.length - i : i } as CSSProperties}>{c}</i>)}
    </span>
  </>
);

/** What the project is, beside its scene. */
function Story({ slug, side, children }: { slug: string; side?: "right"; children?: ReactNode }) {
  const p = project(slug)!;
  return (
    <div className={css.story} data-story="" data-side={side}>
      <div className={css.telling} data-rise="">
        <h3>{p.name}</h3>
        <p className={css.meta}>{p.when}. {p.team}.</p>
        <p>{p.copy}</p>
        <ul className={css.stack} aria-label="Built with">{p.stack.map((s) => <li key={s}>{s}</li>)}</ul>
        <Go href={`/work/${slug}`} className="button" data-magnet="">Read the full story<span className="sr"> of {p.name}</span><ArrowRight size={18} aria-hidden="true" /></Go>
      </div>
      {children}
    </div>
  );
}

/** A real screenshot that opens the project, and leans towards the pointer. */
function Window({ slug, src, alt, caption, className = "" }: { slug: string; src: string; alt: string; caption: string; className?: string }) {
  return (
    <figure className={`${css.window} ${className}`} data-window="">
      <Go href={`/work/${slug}`} data-tilt="" tabIndex={-1} aria-hidden="true">
        <span className={css.glass}><Image src={src} alt="" width={2880} height={1800} sizes="(min-width: 1000px) 60vw, 94vw" /></span>
        <span className={css.open}><ArrowRight size={24} /></span>
      </Go>
      <figcaption><span className="sr">{alt}. </span>{caption}</figcaption>
    </figure>
  );
}

export function Home() {
  return (
    <main id="main" className={css.home}>
      <HomeMotion />

      <section className={css.hero} data-scene="hero" aria-label="Introduction">
        <span className={css.rules} aria-hidden="true" />
        <div className={css.makes} data-foot="">
          <p>I build</p>
          <ul><li>Databases</li><li>Simulations</li><li>Tools</li></ul>
        </div>
        <div className={css.front} data-front="">
          <p className={css.eyebrow}>Working on what runs underneath</p>
          <h1 className={css.name} tabIndex={-1}>
            <Letters word="Aryaman" side="left" /> <Letters word="Sharma" side="right" />
          </h1>
          <p className={css.lead}>I&apos;m a second-year student, building databases, simulations and&nbsp;tools.</p>
          <div className={css.actions}>
            <Go href="/#work" className="button" data-magnet="">Explore my work <ArrowDown aria-hidden="true" /></Go>
            <Go href="/#contact" className={css.talk} data-magnet="">Start a conversation <ArrowUpRight size={20} aria-hidden="true" /></Go>
          </div>
        </div>
        <Portrait />
        <div className={css.foot} data-foot="">
          <span>Scroll to go under <ArrowDown size={14} aria-hidden="true" /></span>
          <span>{person.school}</span>
          <span>B.Tech CSE (AI/ML)</span>
          <MotionSwitch boxed />
        </div>
      </section>

      <section className={css.under} data-scene="under" aria-labelledby="under-title">
        <div className={css.underText}>
          <h2 id="under-title" className={css.big} data-blur="">{person.headline.map((l) => <span key={l}>{l} </span>)}</h2>
          <p className={css.intro} data-words="" data-story-tall="">{person.intro}</p>
        </div>
      </section>

      <section id="work" data-menu="Work" aria-labelledby="query-title">
        <p className="label"><span>The work</span><span>Four projects from 2026</span></p>
        <div className={css.pin} data-pin="query" style={{ "--screens": 2.6 } as CSSProperties}>
          <div className={css.frame}><Queries /></div>
        </div>
        <Story slug="property-search-database" side="right">
          <p className={css.pull} data-blur="">Nine seconds, down to six milliseconds.</p>
        </Story>
      </section>

      <section aria-labelledby="gate-title">
        <div className={css.pin} data-pin="gate" style={{ "--screens": 2.2 } as CSSProperties}>
          <div className={`${css.frame} ${css.gate}`}>
            <h2 id="gate-title" className={css.big} data-blur="">It waits for my&nbsp;answer.</h2>
            <div className={css.phone} data-phone="">
              <div><Image src="/images/work/desktop-control-03-queue.webp" alt="Desktop Control on a phone, with three requests waiting for an answer" width={1170} height={2364} sizes="(min-width: 1000px) 340px, 50vw" /></div>
            </div>
            <Gate />
          </div>
        </div>
        <Story slug="desktop-control" />
      </section>

      <section aria-labelledby="metro-title">
        <div className={css.pin} data-pin="metro" style={{ "--screens": 2.2 } as CSSProperties}>
          <div className={`${css.frame} ${css.metro}`}>
            <h2 id="metro-title" className={css.big} data-blur="">A whole metro, running on a&nbsp;laptop.</h2>
            <Network />
          </div>
        </div>
        <Window slug="delhi-metro-digital-twin" className={css.wide} src="/images/work/metro-01-live-map.webp" alt="Map of Delhi with coloured metro lines and markers for simulated trains" caption="Simulated trains, not live metro data. Map © OpenStreetMap contributors, © CARTO." />
        <Story slug="delhi-metro-digital-twin" side="right">
          <dl className={css.facts} data-rise="">
            <div><dt>lines</dt><dd>12</dd></div>
            <div><dt>station entries</dt><dd>282</dd></div>
            <div><dt>the build run that passed</dt><dd>20</dd></div>
          </dl>
        </Story>
      </section>

      <section className={css.team} data-scene="team" aria-labelledby="team-title">
        <h2 id="team-title" className={css.big} data-blur="">I redesigned it.&nbsp;Twice.</h2>
        <div className={css.pair}>
          <Window slug="hppning" src="/images/work/hppning-01-home.webp" alt="Hppning home page, with sample events beside the headline" caption="Hppning, the home page. Sample events." />
          <Window slug="hppning" src="/images/work/hppning-08-registrations.webp" alt="My registrations page, listing events the user has registered for" caption="My registrations, the page I built. Sample events." />
        </div>
        <Story slug="hppning">
          <div className={css.mine} data-rise="">
            <h4>Aryaman Sharma</h4>
            <p className={css.meta}>My part in it</p>
            <ul>
              <li>Redesigned the event app&apos;s web pages, twice.</li>
              <li>Built the page that shows what you&apos;ve registered for.</li>
              <li>Wrote the code connecting the website to the registrations API.</li>
            </ul>
          </div>
        </Story>
      </section>

      <section className={css.plain} data-story="" aria-labelledby="builds-title">
        <p className="label"><span>Smaller builds</span><span>What I made along the way</span></p>
        <h2 id="builds-title" className="sr">Smaller builds</h2>
        <Builds />
      </section>

      <section id="how" className={css.plain} data-scene="how" data-menu="How I work" aria-labelledby="how-title">
        <p className="label"><span>How I work</span><span>With the evidence</span></p>
        <h2 id="how-title" className="sr">How I work</h2>
        <Statements />
        <div className={css.skills} data-story="" data-rise="">
          {skills.map((s) => (
            <div key={s.group}>
              <h3>{s.group}</h3>
              <ul>{s.items.map((i) => <li key={i}>{i}</li>)}</ul>
            </div>
          ))}
        </div>
        <Practice />
      </section>

      <section id="journey" className={css.journey} data-scene="journey" data-menu="Journey" aria-labelledby="journey-title">
        <div className={css.rail} data-rail="">
          <div className={css.track} data-track="">
            <h2 id="journey-title" className={css.big} data-blur="">Sixteen months, so&nbsp;far.</h2>
            <ol data-story-tall="">
              {journey.map((j) => (
                <li key={j.what} data-entry="">
                  <p className={css.when}>{j.when}</p>
                  <h3>{j.what}</h3>
                  <p>{j.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section id="contact" className={css.contact} data-scene="contact" data-menu="Contact" aria-labelledby="contact-title">
        <Image className={css.again} src="/images/me/seated-cut.webp" alt="" width={1500} height={1310} sizes="(min-width: 1000px) 58vw, 88vw" />
        <h2 id="contact-title" data-blur="">Say hello.</h2>
        <p className={css.email}><a href={`mailto:${person.email}`}>{person.email.split("@")[0]}<wbr />@{person.email.split("@")[1]}</a></p>
        <div className={css.reach}>
          <CopyEmail />
          <Out href={person.github}>GitHub</Out>
          <Out href={person.linkedin}>LinkedIn</Out>
        </div>
      </section>
    </main>
  );
}
