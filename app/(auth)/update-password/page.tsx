import { Suspense } from "react";
import { SiteHeader, SiteFooter } from "@/components/SiteChrome";
import { AuthForm } from "@/components/AuthForm";
import { supabaseConfigured } from "@/lib/config";

export const metadata = { title: "Set a new password" };

export default function Page() {
  return (
    <>
      <SiteHeader />
      <main className="wrap"><Suspense><AuthForm mode="update" configured={supabaseConfigured} /></Suspense></main>
      <SiteFooter />
    </>
  );
}
