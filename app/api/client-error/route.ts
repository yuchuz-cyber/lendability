import { NextResponse } from "next/server";
import { buildReport, logReport } from "@/lib/errorlog";
import { APP_ENV } from "@/lib/config";
import { crossSite } from "@/lib/origin";

// Receives scrubbed error reports from the browser and writes them to the server log.
export async function POST(req: Request) {
  if (crossSite(req.headers, req.url)) return NextResponse.json({ ok: false }, { status: 403 });
  const len = Number(req.headers.get("content-length") || 0);
  if (len > 8000) return NextResponse.json({ ok: false }, { status: 413 });
  const text = await req.text().catch(() => "");
  if (text.length > 8000) return NextResponse.json({ ok: false }, { status: 413 });
  let raw: Record<string, unknown> = {};
  try { raw = JSON.parse(text); } catch { return NextResponse.json({ ok: false }, { status: 400 }); }
  const r = buildReport(raw, "client", APP_ENV);
  if (r) logReport(r);
  return NextResponse.json({ ok: true });
}
