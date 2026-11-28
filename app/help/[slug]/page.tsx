import Link from "next/link";
import { notFound } from "next/navigation";
import { MdPage } from "@/components/MdPage";
import { helpPage, HELP_ORDER } from "@/lib/content";

export const generateStaticParams = () => HELP_ORDER.map(slug => ({ slug }));
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const p = helpPage((await params).slug);
  return { title: p?.title };
}
export default async function HelpArticle({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!HELP_ORDER.includes(slug)) notFound();
  const p = helpPage(slug);
  if (!p) notFound();
  return <MdPage html={p.html}><p className="note"><Link href="/help">Help center</Link> / {p.title}</p></MdPage>;
}
