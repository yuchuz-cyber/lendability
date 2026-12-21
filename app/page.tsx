import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/SiteChrome";
import { WaitlistForm } from "@/components/WaitlistForm";
import { PLANS, SHOW_PRICING, supabaseConfigured } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";

const FEATS = [
  ["Know your score", "A 0 to 100 lendability score across credit, experience, liquidity and the deal, with red flags ranked before a lender finds them."],
  ["Build the package", "Financial statement, track record, renovation budget, rent roll, letters of explanation and a business plan, kept consistent with each other."],
  ["Search lenders", "Published rates and terms from real lenders, plus a fit check against your own file."],
  ["Decode every quote", "All-in cost, cash to close and the fine print that changes the math: draw fees, extensions, prepayment penalties."],
  ["Track to closing", "Seven stages, a conditions list and the cost of every day of delay. You make every decision that moves money."],
  ["Ask the advisor", "Answers from an advisor that knows your file and speaks like a broker with twenty years in the seat."]
];
const STEPS = [
  ["Tell us about you and the deal", "Ten minutes, start to finish."],
  ["Fix what a lender would flag", "Credit, experience and cash gaps, with the specific fix for each."],
  ["Build once, send anywhere", "One consistent package for any lender you choose."],
  ["Close without surprises", "Conditions and deadlines tracked to the wire."]
];

export default async function Home() {
  let signedIn = false;
  if (supabaseConfigured) {
    const supabase = await createClient();
    signedIn = Boolean((await supabase.auth.getUser()).data.user);
  }
  const arc = 251.3, on = arc * 0.82;
  return (
    <>
      <SiteHeader signedIn={signedIn} />
      <main className="wrap stack" style={{ gap: 32, paddingTop: 24 }}>
        <section className="slab">
          <div className="gauge">
            <svg viewBox="0 0 200 112" aria-hidden="true"><path d="M20 100a80 80 0 01160 0" fill="none" stroke="var(--slab-line)" strokeWidth="16" strokeLinecap="round" /><path d="M20 100a80 80 0 01160 0" fill="none" stroke="var(--slab-accent)" strokeWidth="16" strokeLinecap="round" strokeDasharray={`${on} ${arc}`} /></svg>
            <div className="val"><b className="num">82</b><span>Example score</span></div>
          </div>
          <div>
            <span className="eyebrow" style={{ color: "var(--slab-accent)" }}>Fix-and-flip, ground-up and DSCR loans</span>
            <h1 style={{ fontSize: "clamp(30px,6vw,46px)" }}>Get lender-ready before you apply.</h1>
            <p style={{ marginTop: 10, maxWidth: "52ch" }}>Lendability shows real estate investors what a lender will see, builds the loan package, finds lenders that fit, and tracks the file from submission to closing.</p>
            <div className="hero-cta">
              <a className="btn lg onslab" href="#waitlist" style={{ textDecoration: "none" }}>Join the Waiting List</a>
              <Link className="btn lg ghost onslab" href={signedIn ? "/app" : "/login"} style={{ textDecoration: "none" }}>{signedIn ? "Open my workspace" : "Log in"}</Link>
            </div>
          </div>
        </section>

        <section>
          <span className="eyebrow">What you get</span>
          <h2 style={{ margin: "4px 0 12px" }}>Everything a loan broker does, in your hands</h2>
          <div className="grid3">{FEATS.map(([t, d]) => <div className="card" key={t}><h3>{t}</h3><p className="note" style={{ marginTop: 4, fontSize: 13.5 }}>{d}</p></div>)}</div>
        </section>

        <section>
          <span className="eyebrow">How it works</span>
          <h2 style={{ margin: "4px 0 12px" }}>Four steps to a file lenders say yes to</h2>
          <div className="grid3">{STEPS.map(([t, d], i) => <div className="card" key={t}><div className="step-n">{i + 1}</div><h3>{t}</h3><p className="note" style={{ marginTop: 4, fontSize: 13.5 }}>{d}</p></div>)}</div>
        </section>

        <section className="card stack">
          <span className="eyebrow">Your data</span>
          <h2>We never pull your credit</h2>
          <p className="lede">Upload a copy of your own credit report instead. Before anything leaves your device, Lendability blacks out your Social Security number, date of birth and account numbers, and you see every page before it is saved. <Link href="/security">How we protect your data</Link></p>
        </section>

        {SHOW_PRICING && <section id="pricing">
          <span className="eyebrow">Pricing</span>
          <h2 style={{ margin: "4px 0 4px" }}>Paid by you, never by a lender</h2>
          <p className="lede" style={{ marginBottom: 12 }}>Lendability takes no lender fees, so the advice has no one else to please. Every plan starts with a 14-day free trial of everything. <Link href="/help/plans">How plans work</Link></p>
          <div className="grid3">{PLANS.map(p => (
            <div className="card plan" key={p.id}>
              <h3>{p.name}</h3>
              <div className="price">${p.price} <small>/ {p.per}</small></div>
              <ul>{p.feats.map(f => <li key={f}>{f}</li>)}</ul>
            </div>))}
          </div>
        </section>}

        <section id="waitlist" className="card stack">
          <span className="eyebrow">Soft launch December 31, 2026</span>
          <h2>Join the Waiting List</h2>
          <p className="lede">We are opening Lendability to a small group first. Tell us what you&apos;re financing and we&apos;ll email you when your spot opens.</p>
          <WaitlistForm />
          <p className="note">By joining you agree to receive launch emails. Unsubscribe any time. See our <Link href="/privacy">privacy policy</Link>.</p>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
