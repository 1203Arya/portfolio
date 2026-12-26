import { llms } from "@/content/markdown";

export const dynamic = "force-static";
export const GET = () => new Response(llms(), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
