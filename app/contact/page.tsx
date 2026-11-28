import { Suspense } from "react";
import { SiteHeader, SiteFooter } from "@/components/SiteChrome";
import { ContactForm } from "@/components/ContactForm";
import { SUPPORT_EMAIL, supabaseConfigured } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Contact support" };

export default async function Contact() {
  let email: string | undefined;
  if (supabaseConfigured) email = (await (await createClient()).auth.getUser()).data.user?.email ?? undefined;
  return (
    <>
      <SiteHeader signedIn={Boolean(email)} />
      <main className="wrap stack" style={{ paddingTop: 24, maxWidth: 720 }}>
        <div><h1>Contact support</h1><p className="lede">Send us a message here or email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>. We reply within one business day, Monday to Friday.</p></div>
        <Suspense><ContactForm email={email} /></Suspense>
      </main>
      <SiteFooter />
    </>
  );
}
