import { aboutMarkdown, projectMarkdown } from "@/content/markdown";
import { project, projects } from "@/content/projects";

export const dynamic = "force-static";
export const dynamicParams = false;
export const generateStaticParams = () => [{ name: "about" }, ...projects.map(({ slug }) => ({ name: slug }))];

export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const p = project(name);
  return new Response(p ? projectMarkdown(p) : aboutMarkdown(), { headers: { "Content-Type": "text/markdown; charset=utf-8", "X-Robots-Tag": "noindex" } });
}
