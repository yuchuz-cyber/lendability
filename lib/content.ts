import fs from "node:fs";
import path from "node:path";
import { marked } from "marked";
import { SHOW_PRICING } from "./config";

export type Page = { slug: string; title: string; summary: string; html: string };

function load(dir: string, slug: string): Page | null {
  const file = path.join(process.cwd(), "content", dir, `${slug}.md`);
  if (!fs.existsSync(file)) return null;
  const raw = fs.readFileSync(file, "utf8");
  const m = raw.match(/^---\n([\s\S]*?)\n---\n/);
  const meta: Record<string, string> = {};
  if (m) m[1].split("\n").forEach(l => { const i = l.indexOf(":"); if (i > 0) meta[l.slice(0, i).trim()] = l.slice(i + 1).trim(); });
  const body = m ? raw.slice(m[0].length) : raw;
  return { slug, title: meta.title || slug, summary: meta.summary || "", html: marked.parse(body, { async: false }) as string };
}
export const legalPage = (slug: string) => load("legal", slug);
export const helpPage = (slug: string) => load("help", slug);
export const HELP_ORDER = ["getting-started", "faq", "plans", "cancel", "credit-report", "security", "account", "lenders"].filter(s => SHOW_PRICING || s !== "plans");
export const helpIndex = () => HELP_ORDER.map(s => load("help", s)).filter((p): p is Page => Boolean(p));
