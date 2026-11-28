"use client";
import Link from "next/link";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { RedactResult } from "@/lib/redact";

const MAX = 15 * 1024 * 1024;
type Step = "pick" | "working" | "review" | "saving" | "done";

export function CreditReportUpload({ userId }: { userId: string }) {
  const [step, setStep] = useState<Step>("pick");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [res, setRes] = useState<RedactResult | null>(null);
  const [name, setName] = useState("");
  const [score, setScore] = useState("");
  const [checked, setChecked] = useState(false);

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setErr(""); setRes(null); setChecked(false);
    if (f.size > MAX) { setErr("That file is larger than 15 MB. Upload just the summary pages."); return; }
    if (!["application/pdf", "image/jpeg", "image/png"].includes(f.type)) { setErr("Upload a PDF, JPG or PNG file."); return; }
    setName(f.name); setStep("working"); setMsg("Opening the file on your device");
    try {
      const { redactFile } = await import("@/lib/redact");
      const r = await redactFile(f, setMsg);
      setRes(r); setScore(r.score ? String(r.score) : ""); setStep("review");
    } catch (x) {
      setErr(x instanceof Error && x.message.includes("40 pages") ? x.message : "We couldn't open that file. If it is password-protected, save an unprotected copy and try again.");
      setStep("pick");
    }
  }

  async function save() {
    if (!res) return;
    const n = Number(score);
    if (score && (!Number.isInteger(n) || n < 300 || n > 850)) { setErr("A credit score is a whole number from 300 to 850."); return; }
    setStep("saving"); setErr("");
    const supabase = createClient();
    const path = `${userId}/credit-reports/${Date.now()}.pdf`;
    const up = await supabase.storage.from("documents").upload(path, new Blob([res.pdfBytes as BlobPart], { type: "application/pdf" }), { contentType: "application/pdf", upsert: false });
    if (up.error) { setErr("Upload failed. Check your connection and try again."); setStep("review"); return; }
    const method = res.textLayer ? "automatic" : "self_attested";
    await supabase.from("documents").insert({ user_id: userId, kind: "credit_report", storage_path: path, filename: "credit-report-redacted.pdf", pages: res.pages, redaction_count: res.total, redaction_method: method });
    await supabase.from("activity_log").insert({ user_id: userId, action: "credit_report_uploaded", meta: { pages: res.pages, redactions: res.counts, method } });
    const { data } = await supabase.from("workspaces").select("state").eq("user_id", userId).maybeSingle();
    const state = (data?.state && typeof data.state === "object" ? data.state : {}) as Record<string, unknown> & { p?: Record<string, unknown> };
    state.creditReport = { score: score ? n : null, at: new Date().toLocaleDateString("en-US", { dateStyle: "medium" }), redactions: res.total, method };
    if (score && state.p) state.p.fico = n;
    await supabase.from("workspaces").upsert({ user_id: userId, state });
    setStep("done");
  }

  if (step === "done") return (
    <div className="card stack">
      <h2>Saved</h2>
      <p className="lede">Your redacted report is stored in your private document vault{score ? ` and your score of ${score} now drives your lendability score` : ""}. The original file was never uploaded.</p>
      <div className="row"><Link className="btn" href="/app#score" style={{ textDecoration: "none" }}>See my updated score</Link><Link className="btn ghost" href="/app/account">Manage my documents</Link></div>
    </div>
  );

  return (
    <div className="stack">
      {step === "pick" && (
        <div className="card stack">
          <h2>Choose your report</h2>
          <p className="note">PDF downloaded from AnnualCreditReport.com, Experian, Equifax, TransUnion or your card issuer works best. A photo or scan works too, but then you black out the numbers yourself first.</p>
          <label className="drop" htmlFor="cr-file"><b>Tap to choose a PDF, JPG or PNG</b><br /><span className="note">Up to 15 MB and 40 pages. Nothing uploads until you approve the blacked-out version.</span></label>
          <input id="cr-file" type="file" accept="application/pdf,image/jpeg,image/png" onChange={pick} style={{ position: "absolute", opacity: 0, width: 1, height: 1 }} />
          {err && <p className="err" role="alert">{err}</p>}
        </div>
      )}
      {step === "working" && <div className="card"><p role="status">{msg}...</p><p className="note">This runs on your device. Large reports take up to a minute.</p></div>}
      {(step === "review" || step === "saving") && res && (
        <>
          <div className="card stack">
            <div className="row between"><h2>Check every page</h2><span className={`pill ${res.textLayer ? "" : "warn"}`}>{res.textLayer ? `${res.total} item${res.total === 1 ? "" : "s"} blacked out` : "Could not read the text"}</span></div>
            {res.textLayer ? (
              <p className="note">We found and covered {res.counts.ssn} Social Security number{res.counts.ssn === 1 ? "" : "s"}, {res.counts.dob} date{res.counts.dob === 1 ? "" : "s"} of birth and {res.counts.account} account or reference number{res.counts.account === 1 ? "" : "s"} in <b>{name}</b>. The saved copy is a flat image of each page, so the hidden text cannot be recovered. Look at every page below before you save.</p>
            ) : (
              <div className="banner"><span><b>This file is a scan or photo, so we can&apos;t find the numbers automatically.</b> Only save it if you have already blacked out your Social Security number, date of birth and every account number. Otherwise, download a PDF copy of your report and upload that instead.</span></div>
            )}
            <div className="pages">{res.previews.map((p, i) => <figure key={i} style={{ margin: 0 }}><img src={p.dataUrl} alt={`Page ${i + 1} after redaction`} width={p.width} height={p.height} /><figcaption className="note">Page {i + 1}{p.hits ? `: ${p.hits} covered` : ""}</figcaption></figure>)}</div>
          </div>
          <div className="card stack">
            <div className="fields"><label className="f">Credit score shown on the report<input id="cr-score" inputMode="numeric" value={score} onChange={e => setScore(e.target.value.replace(/\D/g, "").slice(0, 3))} placeholder="e.g. 712" /></label></div>
            <p className="note">{res.score ? "We read this from the report. Correct it if it's wrong." : "We couldn't find a score. Type it in, or leave it blank to keep your estimate."}</p>
            <label className="task"><input type="checkbox" id="cr-confirm" checked={checked} onChange={e => setChecked(e.target.checked)} /><span>{res.textLayer ? "I checked every page and no Social Security number, date of birth or account number is visible." : "I blacked out my Social Security number, date of birth and every account number before choosing this file."}</span></label>
            {err && <p className="err" role="alert">{err}</p>}
            <div className="row"><button className="btn" type="button" disabled={!checked || step === "saving"} onClick={save}>{step === "saving" ? "Saving..." : "Save the redacted copy"}</button><button className="btn ghost" type="button" onClick={() => { setRes(null); setStep("pick"); }}>Choose a different file</button></div>
            <p className="note">Something still visible? Don&apos;t save. Black it out in your PDF app and upload that copy, or <Link href="/contact">tell us</Link> so we can improve detection.</p>
          </div>
        </>
      )}
    </div>
  );
}
