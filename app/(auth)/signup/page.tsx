import { Suspense } from "react";
import { SiteHeader, SiteFooter } from "@/components/SiteChrome";
import { AuthForm } from "@/components/AuthForm";
import { supabaseConfigured } from "@/lib/config";

export const metadata = { title: "Create account" };

export default function Page() {
  return (
    <>
      <SiteHeader />
      <main className="wrap"><Suspense><AuthForm mode="signup" configured={supabaseConfigured} /></Suspense></main>
      <SiteFooter />
    </>
  );
}
