import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CaseStudy } from "@/components/work/CaseStudy";
import { project, projects } from "@/content/projects";
import { projectData } from "@/content/structured";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => projects.map(({ slug }) => ({ slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = project((await params).slug);
  if (!p) return {};
  const url = `/work/${p.slug}`;
  return {
    title: p.name,
    description: p.summary,
    alternates: { canonical: url, types: { "text/markdown": `${url}.md` } },
    openGraph: { type: "article", url, title: p.name, description: p.summary, images: [{ url: `/og/${p.slug}.jpg`, width: 1200, height: 630, alt: p.headline }] },
  };
}

export default async function Page({ params }: Props) {
  const p = project((await params).slug);
  if (!p) notFound();
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(projectData(p)) }} />
      <CaseStudy project={p} />
    </>
  );
}
