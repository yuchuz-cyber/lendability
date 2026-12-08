import Link from "next/link";
import { DocList } from "@/components/DocList";
import { createClient } from "@/lib/supabase/server";
import { PLANS, SUPPORT_EMAIL } from "@/lib/config";
import { accessFor } from "@/lib/entitlements";

export const metadata = { title: "Account" };

export default async function Account() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const [{ data: profile }, { data: docs }, { data: consents }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user!.id).maybeSingle(),
    supabase.from("documents").select("*").order("created_at", { ascending: false }),
    supabase.from("consents").select("kind, version, accepted_at").order("accepted_at", { ascending: false })
  ]);
  const plan = profile?.plan ?? "trial";
  const trialEnds = profile?.trial_ends_at ? new Date(profile.trial_ends_at).toLocaleDateString("en-US", { dateStyle: "medium" }) : "";
  const P = PLANS.find(p => p.id === plan);
  const access = accessFor(profile);
  return (
    <div className="stack" style={{ paddingTop: 20 }}>
      <div><h1>Account</h1><p className="lede">Signed in as {user!.email}.</p></div>
      <div className="card stack">
        <div className="row between"><div><span className="eyebrow">Plan</span><h2>{plan === "trial" ? "Free trial (everything included)" : P?.name ?? plan}</h2></div>{plan === "trial" && <span className="pill">Ends {trialEnds}</span>}</div>
        {access.billing && plan === "trial" && !access.trialActive && <p className="note"><strong>Your free trial has ended.</strong> Choose a plan to keep using the workspace. Your documents stay in your vault either way.</p>}
        {access.billing && plan === "canceled" && <p className="note"><strong>Your plan is canceled.</strong> Your documents stay in your vault until you ask us to delete them.</p>}
        {!access.billing && <p className="note">Paid plans open at launch. During the soft launch your trial includes every feature and no card is on file, so there is nothing to cancel or be charged. <Link href="/help/plans">How plans work</Link> · <Link href="/help/cancel">How to cancel</Link></p>}
      </div>
      <div className="card stack">
        <h2>My documents</h2>
        <p className="note">Stored in a private, encrypted vault only you can open. Links to open a file expire after 60 seconds.</p>
        <DocList docs={docs ?? []} />
      </div>
      <div className="card stack">
        <h2>Privacy and your data</h2>
        <ul className="note" style={{ margin: 0, paddingLeft: 18 }}>
          <li>Accepted: {consents?.length ? consents.map(c => `terms version ${c.version} on ${new Date(c.accepted_at).toLocaleDateString("en-US", { dateStyle: "medium" })}`).join("; ") : "not recorded"}</li>
          <li>To export or delete all of your data, email <a href={`mailto:${SUPPORT_EMAIL}?subject=Delete%20my%20account`}>{SUPPORT_EMAIL}</a> from this address or use the <Link href="/contact?topic=privacy">contact form</Link>. We complete requests within 30 days.</li>
          <li><Link href="/privacy">Privacy policy</Link> · <Link href="/security">How we protect your data</Link></li>
        </ul>
      </div>
    </div>
  );
}
