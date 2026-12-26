import { type Project } from "./projects";
import { person, siteUrl } from "./site";

const author = { "@type": "Person", "@id": `${siteUrl}/#person`, name: person.name, url: siteUrl };

export const homeData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      ...author,
      description: person.role,
      email: `mailto:${person.email}`,
      affiliation: { "@type": "CollegeOrUniversity", name: person.school },
      sameAs: [person.github, person.linkedin],
    },
    { "@type": "WebSite", "@id": `${siteUrl}/#site`, url: siteUrl, name: person.name, inLanguage: "en", author: { "@id": author["@id"] } },
  ],
};

export const projectData = (p: Project) => ({
  "@context": "https://schema.org",
  "@type": p.repo ? "SoftwareSourceCode" : "CreativeWork",
  name: p.name,
  description: p.summary,
  url: `${siteUrl}/work/${p.slug}`,
  [p.team.startsWith("Independent") ? "author" : "contributor"]: author,
  ...(p.repo ? { codeRepository: p.repo } : {}),
  image: `${siteUrl}/og/${p.slug}.png`,
});
