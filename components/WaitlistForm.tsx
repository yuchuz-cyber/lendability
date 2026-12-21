"use client";
import { useState } from "react";

export function WaitlistForm() {
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [msg, setMsg] = useState("");
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setState("busy");
    const r = await fetch("/api/waitlist", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(Object.fromEntries(f)) });
    const j = await r.json().catch(() => ({}));
    if (r.ok) { setState("done"); setMsg("You're on the waiting list. We'll email you when your spot opens."); }
    else { setState("error"); setMsg(j.error || "That didn't go through. Try again in a minute."); }
  }
  if (state === "done") return <p className="ok" role="status" style={{ fontSize: 15 }}>{msg}</p>;
  return (
    <form onSubmit={submit} className="stack" style={{ gap: 12 }}>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" defaultValue="" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, opacity: 0 }} />
      <div className="fields">
        <label className="f">Email<input id="wl-email" name="email" type="email" required autoComplete="email" placeholder="you@example.com" /></label>
        <label className="f">Loan you need next<select id="wl-type" name="loan_type" defaultValue="flip"><option value="flip">Fix and flip</option><option value="dscr">DSCR rental</option><option value="ground">Ground-up construction</option><option value="unsure">Not sure yet</option></select></label>
        <label className="f">State (2 letters)<input id="wl-state" name="state" maxLength={2} placeholder="PA" /></label>
      </div>
      <div className="row"><button className="btn lg" type="submit" disabled={state === "busy"}>{state === "busy" ? "Joining..." : "Join the Waiting List"}</button>{state === "error" && <span className="err">{msg}</span>}</div>
    </form>
  );
}
