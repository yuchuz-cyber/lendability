import { SiteHeader, SiteFooter } from "./SiteChrome";
export function MdPage({ html, children }: { html: string; children?: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main className="wrap" style={{ paddingTop: 24 }}>
        {children}
        <article className="prose" dangerouslySetInnerHTML={{ __html: html }} />
      </main>
      <SiteFooter />
    </>
  );
}
