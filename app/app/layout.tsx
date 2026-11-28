import Link from "next/link";
import { redirect } from "next/navigation";
import { Brand } from "@/components/Brand";
import { EnvBar, SiteFooter } from "@/components/SiteChrome";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "My workspace" };

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return (
    <>
      <header className="site-head">
        <EnvBar />
        <div className="wrap">
          <Brand href="/app" />
          <nav aria-label="Account">
            <Link href="/app">Workspace</Link>
            <Link href="/app/credit-report">Credit report</Link>
            <Link href="/app/account">Account</Link>
            <Link href="/help">Help</Link>
            <form action="/auth/signout" method="post"><button className="btn ghost sm" type="submit">Log out</button></form>
          </nav>
        </div>
      </header>
      <main className="wrap" style={{ paddingBottom: 100 }}>{children}</main>
      <SiteFooter />
    </>
  );
}
