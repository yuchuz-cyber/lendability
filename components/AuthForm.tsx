"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { TERMS_VERSION } from "@/lib/config";
import { safeNext } from "@/lib/safe-next";

type Mode = "login" | "signup" | "forgot" | "update";

const TITLES: Record<Mode, [string, string]> = {
  login: ["Log in", "Welcome back."],
  signup: ["Create your account", "Start a 14-day free trial. No card needed during the soft launch."],
  forgot: ["Reset your password", "We'll email you a link to set a new one."],
  update: ["Set a new password", "Choose a password of at least 10 characters."]
};

export function AuthForm({ mode, configured }: { mode: Mode; configured: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"), "/app", ["/app"]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(params.get("error") ? "That link has expired or was already used. Request a new one." : "");
  const [ok, setOk] = useState("");
  const [title, sub] = TITLES[mode];

  if (!configured) {
    return (
      <div className="card authcard stack">
        <h1>{title}</h1>
        <div className="banner"><span><b>Accounts open soon.</b> Sign-in is being connected on this site. <Link href="/#waitlist">Join the waitlist</Link> to hear when it opens.</span></div>
      </div>
    );
  }

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErr(""); setOk("");
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email") || "").trim();
    const password = String(f.get("password") || "");
    const supabase = createClient();
    setBusy(true);
    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw new Error(error.message.includes("Invalid") ? "That email and password don't match. Try again or reset your password." : error.message);
        router.replace(next); router.refresh();
      } else if (mode === "signup") {
        if (!f.get("agree")) throw new Error("Please accept the terms, privacy policy and disclosures to continue.");
        if (password.length < 10) throw new Error("Use a password of at least 10 characters.");
        const { data, error } = await supabase.auth.signUp({
          email, password,
          options: { emailRedirectTo: `${origin}/auth/callback?next=/app`, data: { full_name: String(f.get("full_name") || "").trim(), terms_version: TERMS_VERSION } }
        });
        if (error) throw new Error(error.message);
        if (data.session) { router.replace("/app"); router.refresh(); }
        else setOk("Check your email for a link to confirm your account.");
      } else if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${origin}/auth/callback?next=/update-password` });
        if (error) throw new Error(error.message);
        setOk("If an account exists for that email, a reset link is on its way.");
      } else {
        if (password.length < 10) throw new Error("Use a password of at least 10 characters.");
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw new Error(error.message);
        router.replace("/app"); router.refresh();
      }
    } catch (x) {
      setErr(x instanceof Error ? x.message : "Something went wrong. Try again.");
    } finally { setBusy(false); }
  }

  async function magicLink(e: React.MouseEvent<HTMLButtonElement>) {
    const form = e.currentTarget.form!;
    const email = String(new FormData(form).get("email") || "").trim();
    if (!/^\S+@\S+\.\S+$/.test(email)) { setErr("Enter your email first, then tap the link button."); return; }
    setBusy(true); setErr("");
    const { error } = await createClient().auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}` } });
    setBusy(false);
    if (error) setErr(error.message); else setOk("Check your email for a sign-in link.");
  }

  async function google() {
    const { error } = await createClient().auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}` } });
    if (error) setErr("Google sign-in isn't available yet. Use email and password.");
  }

  return (
    <div className="card authcard stack">
      <div><h1>{title}</h1><p className="lede">{sub}</p></div>
      <form className="stack" onSubmit={submit} noValidate>
        {mode === "signup" && <label className="f">Full name<input id="full_name" name="full_name" autoComplete="name" required /></label>}
        {mode !== "update" && <label className="f">Email<input id="email" name="email" type="email" autoComplete="email" required /></label>}
        {mode !== "forgot" && <label className="f">{mode === "update" ? "New password" : "Password"}<input id="password" name="password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={mode === "login" ? 1 : 10} /></label>}
        {mode === "signup" && (
          <label className="task"><input type="checkbox" id="agree" name="agree" /><span>I agree to the <Link href="/terms" target="_blank">terms of service</Link> and <Link href="/privacy" target="_blank">privacy policy</Link>, and I understand Lendability is education and document preparation, not a lender, broker or loan officer (<Link href="/disclosures" target="_blank">disclosures</Link>).</span></label>
        )}
        {err && <p className="err" role="alert">{err}</p>}
        {ok && <p className="ok" role="status">{ok}</p>}
        <button className="btn lg" type="submit" disabled={busy}>{busy ? "Please wait..." : mode === "login" ? "Log in" : mode === "signup" ? "Create account" : mode === "forgot" ? "Send reset link" : "Save new password"}</button>
        {mode === "login" && <button className="btn ghost" type="button" onClick={magicLink} disabled={busy}>Email me a sign-in link instead</button>}
      </form>
      {(mode === "login" || mode === "signup") && <button className="btn ghost" type="button" onClick={google}>Continue with Google</button>}
      <div className="row between note">
        {mode === "login" && <><Link href="/signup">Create an account</Link><Link href="/forgot-password">Forgot password?</Link></>}
        {mode === "signup" && <Link href="/login">I already have an account</Link>}
        {mode === "forgot" && <Link href="/login">Back to log in</Link>}
      </div>
    </div>
  );
}
