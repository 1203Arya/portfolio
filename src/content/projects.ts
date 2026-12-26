export type Figure = { src: string; alt: string; caption: string; phone?: boolean };
export type Section = { id: string; title: string; body: string[]; figures?: Figure[]; pair?: boolean };
export type Project = {
  slug: string;
  name: string;
  headline: string;
  when: string;
  team: string;
  stack: string[];
  /** Approved copy. Ask Aryaman before changing it. */
  copy: string;
  summary: string;
  still: string;
  /** What the drawing shows, where that needs saying. */
  drawn?: string;
  repo?: string;
  notice?: string;
  sections: Section[];
};

const shot = (file: string, alt: string, caption: string, phone = false): Figure => ({ src: `/images/work/${file}.webp`, alt, caption, phone });
const mapCredit = "Simulated trains, not live metro data. Map © OpenStreetMap contributors, © CARTO.";

export const projects: Project[] = [
  {
    slug: "property-search-database",
    name: "Property search database",
    headline: "Nine seconds, down to six milliseconds.",
    when: "November 2026",
    team: "Coursework, team of four",
    stack: ["PostgreSQL", "SQL"],
    summary: "How one PostgreSQL query went from 9,226.7 ms to 6.3 ms, and which queries got slower.",
    copy: "One search took 9,226.7 milliseconds because it kept repeating the same nested lookups. I rewrote them as a join and added an index, and it finished in 6.3. Another query returned nothing when it should have found 120 rows, because of how SQL handles empty values. I fixed that too. Not everything got faster: one bulk update went from 65 to 547 milliseconds, and that's in the report. This was coursework by a team of four, and the optimisation was my part.",
    still: "queries-mist",
    drawn: "All 30 queries before the work, on one scale. The long one took 9,226.7 ms.",
    sections: [
      { id: "problem", title: "The problem", body: ["We had a property search database in PostgreSQL and 30 queries to benchmark it with. Most took a few milliseconds. One took more than nine seconds, because it ran the same nested subqueries again and again."] },
      { id: "my-part", title: "My part", body: ["I did the optimisation phase: the indexes, the query rewrites, the benchmarks and the report. For the slow query I replaced the nested subqueries with a join and added an index.", "Timing each query before and after also turned up a bug. One returned 0 rows when it should have returned 120, because of how SQL treats NULL, its marker for an empty value. The rewrite fixed it."] },
      { id: "team", title: "The team's part", body: ["Four of us worked on this. A teammate did the later phase, with a larger dataset and partitioning. That part isn't mine."] },
      { id: "result", title: "What happened", body: ["The slow query fell from 9,226.7 ms to 6.3 ms. The report gives an average of three runs for every query, before and after.", "The join doesn't get all the credit. When the original query was run again with only the index added, most of the time had already gone. The two together were fastest."] },
      { id: "cost", title: "What it cost", body: ["Two queries became clearly slower. A bulk update went from 65 ms to 547 ms, and one read went from 46 ms to 87 ms. A few others slowed by about 2 ms or less. An index has to be kept up to date, so making reads faster can make writes slower."] },
    ],
  },
  {
    slug: "desktop-control",
    name: "Desktop Control",
    headline: "It waits for my answer.",
    when: "July 2026",
    team: "Independent project",
    stack: ["Python", "FastAPI", "WebSockets", "Next.js"],
    summary: "A prototype for approving or denying an AI coding assistant's actions from a phone.",
    copy: "When my AI coding assistant wants to run something, it stops and asks my phone. If I press Deny, the command doesn't run. It's a prototype for a home network and has no login yet, so I wouldn't put it on the open internet.",
    still: "gate-mist",
    sections: [
      { id: "problem", title: "The problem", body: ["An AI coding assistant can run commands on a laptop. I wanted to approve or deny each one from my phone."] },
      {
        id: "my-part",
        title: "My part",
        body: ["I built it on my own. A hook pauses the assistant before it acts. A small agent on the laptop passes the request to a server, and the server sends it to the phone. My answer travels back the same way and decides what happens."],
        figures: [
          shot("desktop-control-02-request", "Phone screen showing one request to run npm test, with Deny and Approve buttons", "The assistant asks to run its tests.", true),
          shot("desktop-control-03-queue", "Phone screen showing three requests waiting in a queue", "Three requests waiting.", true),
          shot("desktop-control-04-after-approve", "Phone screen with two requests left after one was approved", "The first is approved, and two are left.", true),
        ],
      },
      { id: "result", title: "What happened", body: ["It works in a local run. With requests queued up, Approve let an action continue, and Deny blocked a git push before it ran."] },
      { id: "wrong", title: "What is still wrong", body: ["It has no sign-in, so anyone who can reach the server could answer for me. It belongs on a home network, not the open internet. It also has no automated tests."] },
    ],
  },
  {
    slug: "delhi-metro-digital-twin",
    name: "Delhi Metro Digital Twin",
    headline: "A whole metro, running on a laptop.",
    when: "July 2026",
    team: "Independent project",
    stack: ["FastAPI", "Next.js", "PostgreSQL with PostGIS", "Redis", "scikit-learn", "Docker"],
    summary: "Simulated trains and passengers on 12 Delhi Metro lines, drawn on a map.",
    copy: "Trains and passengers, simulated across 12 lines and drawn on a map. The build pipeline failed again and again before run 20 finally passed. I also worked on predicting delays and demand, using data I generated, but that part isn't connected to the app yet. It's an independent student project, not affiliated with DMRC.",
    still: "metro-mist",
    notice: "Independent student project, not affiliated with DMRC.",
    sections: [
      { id: "problem", title: "The problem", body: ["I wanted to simulate trains and passengers moving around the Delhi Metro, and watch it happen on a map. The network has 12 lines and 282 station entries."] },
      {
        id: "my-part",
        title: "My part",
        body: ["It's my own project. The simulation, map data, database, backend and web app are separate packages."],
        figures: [shot("metro-01-live-map", "Map of Delhi with coloured metro lines and markers for simulated trains", mapCredit), shot("metro-04-station", "Station view for Rajiv Chowk with an arriving train", `Rajiv Chowk, with a train arriving. ${mapCredit}`)],
      },
      {
        id: "result",
        title: "What happened",
        body: ["It runs. The web app shows where each simulated train is, how fast it's going and when it should arrive. The build pipeline passed on run 20, after a long series of failed or cancelled runs. In the last test run, 54 Python tests passed and 4 were skipped."],
        figures: [shot("metro-02-timetable", "Table listing the status of each simulated train", "The status of each simulated train."), shot("metro-03-train-positions", "Table of simulated trains with speed, location and arrival estimate", "Speed, location and arrival estimate for each simulated train.")],
      },
      { id: "wrong", title: "What is still wrong", body: ["The delay and demand predictions, trained with scikit-learn on data I generated, aren't connected to the app. Delay tracking isn't built. Train positions on the map are approximate."] },
    ],
  },
  {
    slug: "hppning",
    name: "Hppning",
    headline: "Four people, one app.",
    when: "November 2026",
    team: "Team of four",
    stack: ["Next.js", "React", "CSS"],
    summary: "An events app by a team of four. I redesigned the web pages and connected them to registrations.",
    copy: "Four of us built an events app. I redesigned the web pages, twice, and built the page that lists what you've registered for. I also wrote the code that connects the website to registrations. 3utkarsh built the API behind it, ayanahmad77 built the event page that uses it, and Sayed Al Amaan Zaidi set up the app.",
    still: "weave-wide",
    repo: "https://github.com/amaan1114/Hppning",
    sections: [
      { id: "problem", title: "The problem", body: ["We were building an app where people can create events, find them and register. My job was mostly the part you see."], figures: [shot("hppning-01-home", "Hppning home page with the headline Good things happen when we show up", "The home page.")] },
      {
        id: "my-part",
        title: "My part",
        body: ["I redesigned the web pages twice, and wrote a design file for the first version. I built My registrations, the page that lists the events you've signed up for. I also wrote the code that connects the website to the registrations API."],
        figures: [shot("hppning-08-registrations", "My registrations page listing events the user has registered for", "My registrations, the page I built. Sample events.")],
      },
      {
        id: "team",
        title: "The team's part",
        body: ["Sayed Al Amaan Zaidi set up the app. 3utkarsh built the registrations API. ayanahmad77 built the event page, which uses my connecting code to register you."],
        pair: true,
        figures: [shot("hppning-06-event-detail", "Event page before registering", "ayanahmad77's event page, before registering."), shot("hppning-07-registered", "The same event page after registering", "The same page, after registering. Sample event.")],
      },
      {
        id: "result",
        title: "What happened",
        body: ["You can create an account, confirm your email, create an event, search for one and register."],
        pair: true,
        figures: [shot("hppning-03-create-event", "Form for creating an event", "Creating an event."), shot("hppning-05-search", "Events list filtered by a search", "Searching for an event. Sample events.")],
      },
      { id: "wrong", title: "What is still wrong", body: ["After you sign up, the page can show an error even though the account was created. The form is cleared at the wrong moment. It's a small fix."] },
    ],
  },
];

export const project = (slug: string) => projects.find((p) => p.slug === slug);
