import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { crossSite } from "@/lib/origin";

// The Log out button posts here from our own pages. A form on another site
// could post here too and sign the investor out mid-session, so cross-site
// browser posts are refused like the API routes.
export async function POST(request: Request) {
  if (crossSite(request.headers, request.url)) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const supabase = await createClient();
  await supabase.auth.signOut();
  return NextResponse.redirect(new URL("/", request.url), { status: 303 });
}
