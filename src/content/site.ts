export const siteUrl = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000")
).replace(/\/$/, "");

export const person = {
  name: "Aryaman Sharma",
  title: "Aspiring AI engineer",
  school: "Newton School of Technology",
  degree: "B.Tech in Computer Science and Engineering (AI/ML)",
  role: "Aspiring AI engineer. Second-year computer science student at Newton School of Technology.",
  headline: ["Every app has a surface.", "I like what runs underneath."],
  intro:
    "I'm Aryaman, a second-year B.Tech student in computer science and AI/ML at Newton School of Technology. I want to become an AI engineer. Most of what I've built so far sits underneath the screen: faster database queries, a simulated metro, a tool that lets me approve commands on my laptop from my phone.",
  email: "aryamansharma1203@gmail.com",
  github: "https://github.com/1203Arya",
  linkedin: "https://www.linkedin.com/in/aryaman-sharma-1a0601359/",
};

export const menu = [
  { label: "Work", href: "/#work" },
  { label: "How I work", href: "/#how" },
  { label: "Journey", href: "/#journey" },
  { label: "Have a question about me?", href: "/ask" },
  { label: "Contact", href: "/#contact" },
];

export const statements = [
  {
    say: "I keep going until it runs.",
    proof:
      "The metro project's build pipeline passed on run 20, after a long series of failed or cancelled runs.",
  },
  {
    say: "I measure, then write down what got worse.",
    proof:
      "For the property database I compared all 30 queries before and after. One fell from 9,226.7 ms to 6.3 ms. Two got clearly slower, and they are in the report with the rest.",
  },
  {
    say: "If a tool is missing, I build it.",
    proof:
      "Desktop Control started that way: I wanted to approve commands from my phone, so I built something that asks. The Android TV app is the same idea, one website full screen, run from the remote.",
  },
];

export const skills = [
  { group: "Used most", items: ["JavaScript", "React", "Next.js", "CSS", "PostgreSQL", "SQL indexing and query tuning"] },
  { group: "Used in projects", items: ["Python", "FastAPI", "Docker", "GitHub Actions"] },
  { group: "Learning", items: ["Node.js", "Express", "Prisma", "REST APIs", "Sign-in and permissions"] },
  { group: "Tried in one project", items: ["Java for Android", "TensorFlow", "scikit-learn"] },
];

export const builds = [
  { what: "Movie Explorer", when: "March to April 2026", with: "JavaScript", text: "A film search with filters, favourites and offline support.", shot: { src: "/images/journey/movie-explorer-02-dark.webp", alt: "Movie Explorer in dark mode, showing a grid of film posters from a search", note: "Film posters belong to their studios." } },
  { what: "PathForge", when: "May 2026", with: "React, in a team", text: "I built the footer, the feature cards and the dashboard's navigation bar.", shot: { src: "/images/journey/pathforge-feature-cards.webp", alt: "Feature cards from the PathForge landing page", note: "The feature cards I built." } },
  { what: "Cats or dogs", when: "July 2026", with: "Python, TensorFlow", text: "A small model that got 77% of 5,000 unseen photos right, and 99.1% of the ones it had trained on. It memorised more than it learned." },
  { what: "One website, on a TV", when: "December 2026", with: "Java, Android TV", text: "An app that opens one chosen website full screen, controlled by the TV remote." },
];

export const journey: { when: string; what: string; text: string }[] = [
  { when: "September to December 2025", what: "First pages", text: "First Git exercises, HTML and CSS pages, and a first static site." },
  {
    when: "March to April 2026",
    what: "Movie Explorer",
    text: "A film search in plain JavaScript, with filters, favourites and offline support.",
  },
  {
    when: "May 2026",
    what: "PathForge",
    text: "My first React work in a team. I built the footer, the feature cards and the dashboard's navigation bar.",
  },
  {
    when: "July 2026",
    what: "Three projects in about a week",
    text: "Desktop Control, the metro twin, and a small TensorFlow model that tells cats from dogs. The model got 77% of 5,000 unseen photos right, and 99.1% of the ones it had trained on, so it memorised more than it learned.",
  },
  { when: "September 2026", what: "Head of Logistics, Drishya Film Club", text: "A role in a college club." },
  { when: "September to November 2026", what: "Backend and databases", text: "Express, Prisma, sign-in, the property database and Hppning." },
  { when: "December 2026", what: "Java on Android TV", text: "An app that opens one chosen website full screen, controlled by the TV remote." },
];
