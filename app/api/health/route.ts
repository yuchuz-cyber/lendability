import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { APP_ENV, supabaseConfigured } from "@/lib/config";
import { crossSite } from "@/lib/origin";

// Health check for uptime monitors and the launch smoke test (scripts/smoke.ts).
// Reports only: environment, deployed commit, and whether the database answers a
// public read. No user data, no secrets, no cookies used. Never cached.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (crossSite(req.headers, req.url)) return NextResponse.json({ error: "Bad request" }, { status: 403 });
  const commit = (process.env.VERCEL_GIT_COMMIT_SHA || "local").slice(0, 7);
  let db: "ok" | "down" | "unconfigured" = "unconfigured";
  if (supabaseConfigured) {
    try {
      const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
      const { error } = await Promise.race([
        sb.from("lender_programs").select("id", { head: true, count: "exact" }),
        new Promise<{ error: Error }>((r) => setTimeout(() => r({ error: new Error("timeout") }), 4000))
      ]);
      db = error ? "down" : "ok";
    } catch { db = "down"; }
  }
  const ok = db === "ok";
  return NextResponse.json({ ok, env: APP_ENV, commit, db }, { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
