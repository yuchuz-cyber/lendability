"use client";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

const TOPICS = [["account", "Account or sign-in"], ["billing", "Plans and billing"], ["cancel", "Cancel my plan"], ["credit_report", "Credit report upload"], ["privacy", "Privacy, export or delete my data"], ["bug", "Something isn't working"], ["other", "Something else"]];

export function ContactForm({ email }: { email?: string }) {
  const q = useSearchParams();
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [err, setErr] = useState("");
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setErr("");
    const body = Object.fromEntries(new FormData(e.currentTarget));
    setState("busy");
    const r = await fetch("/api/support", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (r.ok) setState("done"); else { setState("idle"); setErr(j.error || "That didn't send. Email support@lendability.app instead."); }
  }
  if (state === "done") return <div className="card"><h2>Message received</h2><p className="lede">We reply by email within one business day.</p></div>;
  return (
    <form className="card stack" onSubmit={submit}>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" defaultValue="" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, opacity: 0 }} />
      <div className="fields">
        <label className="f">Your email<input id="ct-email" name="email" type="email" required defaultValue={email} autoComplete="email" /></label>
        <label className="f">Topic<select id="ct-topic" name="topic" defaultValue={q.get("topic") || "account"}>{TOPICS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      </div>
      <label className="f">How can we help?<textarea id="ct-msg" name="message" required minLength={5} maxLength={5000} placeholder="Do not include Social Security, account or card numbers." /></label>
      {err && <p className="err" role="alert">{err}</p>}
      <button className="btn" type="submit" disabled={state === "busy"}>{state === "busy" ? "Sending..." : "Send message"}</button>
    </form>
  );
}
