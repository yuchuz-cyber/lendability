"use client";
import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { EngineProgram } from "@/lib/lenders";

type Mounted = { getState: () => unknown };
declare global { interface Window { LendabilityWorkspace?: { mount: (o: object) => Mounted } } }

async function callAI(input: unknown, opts: { json?: boolean; advisor?: boolean; file?: string } = {}) {
  const r = await fetch("/api/advisor", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ input, ...opts }) });
  if (!r.ok) throw Object.assign(new Error("ai"), { status: r.status });
  return r.json();
}

async function exportDoc({ kind, title, text, format }: { kind: string; title: string; text: string; format: "pdf" | "docx" }) {
  const { exportDocument, exportFileName, MIME } = await import("@/lib/docexport");
  const bytes = await exportDocument(title, text, format);
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: MIME[format] }));
  const a = document.createElement("a");
  a.href = url; a.download = exportFileName(kind === "pfs" ? "financial-statement" : title, format);
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Workspace({ userId, initial, aiEnabled, programs = [] }: { userId: string; initial: unknown; aiEnabled: boolean; programs?: EngineProgram[] }) {
  const el = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState("");
  useEffect(() => { if (window.LendabilityWorkspace) setReady(true); }, []);
  useEffect(() => {
    if (!ready || !el.current || !window.LendabilityWorkspace) return;
    const supabase = createClient();
    window.LendabilityWorkspace.mount({
      el: el.current,
      state: initial,
      ai: aiEnabled ? callAI : null,
      exportDoc,
      programs,
      save: async (s: unknown) => {
        const { error } = await supabase.from("workspaces").upsert({ user_id: userId, state: s });
        setStatus(error ? "Not saved. Check your connection." : "Saved");
      }
    });
  }, [ready, initial, userId, aiEnabled, programs]);
  return (
    <>
      <Script src="/engine/workspace.js" strategy="afterInteractive" onReady={() => setReady(true)} />
      <p className="note" aria-live="polite" style={{ textAlign: "right", minHeight: 18, margin: "8px 0 0" }}>{status}</p>
      <div ref={el}>{!ready && <p className="note">Loading your workspace...</p>}</div>
    </>
  );
}
