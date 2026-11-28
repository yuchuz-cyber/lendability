import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/SiteChrome";
import { helpIndex } from "@/lib/content";
import { SUPPORT_EMAIL } from "@/lib/config";

export const metadata = { title: "Help center" };

export default function Help() {
  const pages = helpIndex();
  return (
    <>
      <SiteHeader />
      <main className="wrap stack" style={{ paddingTop: 24 }}>
        <div><h1>Help center</h1><p className="lede">Answers about your account, plans, documents and data. Still stuck? <Link href="/contact">Contact support</Link> or email {SUPPORT_EMAIL}. We reply within one business day.</p></div>
        <div className="helpgrid">{pages.map(p => <Link key={p.slug} href={`/help/${p.slug}`} className="card"><h3>{p.title}</h3><p className="note" style={{ marginTop: 4 }}>{p.summary}</p></Link>)}</div>
      </main>
      <SiteFooter />
    </>
  );
}
