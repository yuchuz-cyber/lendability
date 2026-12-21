import Link from "next/link";
import { Brand } from "./Brand";
import { APP_ENV, SHOW_PRICING, SUPPORT_EMAIL } from "@/lib/config";

export function EnvBar() {
  if (APP_ENV === "production") return null;
  return <div className="envbar">Staging site. Test data only; do not upload real documents here.</div>;
}

export function SiteHeader({ signedIn = false }: { signedIn?: boolean }) {
  return (
    <header className="site-head">
      <EnvBar />
      <div className="wrap">
        <Brand />
        <nav aria-label="Main">
          {SHOW_PRICING && <Link href="/#pricing">Pricing</Link>}
          <Link href="/help">Help</Link>
          {signedIn ? <Link className="btn sm" style={{ color: "var(--accent-ink)" }} href="/app">Open my workspace</Link>
            : <><Link href="/login">Log in</Link><Link className="btn sm" style={{ color: "var(--accent-ink)" }} href="/#waitlist">Join the Waiting List</Link></>}
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-foot">
      <div className="wrap">
        <div className="cols">
          <div style={{ maxWidth: "60ch" }}>
            <p style={{ margin: "0 0 8px" }}>Lendability LLC is not a lender, mortgage broker or loan officer, and does not arrange, negotiate or make loans. Everything here is education and document preparation for business-purpose investment loans. Lender information is a dated snapshot of what lenders publish and may have changed.</p>
            <p style={{ margin: 0 }}>Questions: <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a></p>
          </div>
          <nav aria-label="Legal and help">
            <Link href="/help">Help center</Link>
            <Link href="/contact">Contact</Link>
            <Link href="/terms">Terms</Link>
            <Link href="/privacy">Privacy</Link>
            <Link href="/disclosures">Disclosures</Link>
            <Link href="/security">Security</Link>
          </nav>
        </div>
        <p style={{ marginTop: 16 }}>&copy; 2026 Lendability LLC</p>
      </div>
    </footer>
  );
}
