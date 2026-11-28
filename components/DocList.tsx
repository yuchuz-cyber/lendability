"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Doc = { id: string; kind: string; storage_path: string; filename: string | null; pages: number | null; redaction_count: number; redaction_method: string; created_at: string };

export function DocList({ docs: initial }: { docs: Doc[] }) {
  const [docs, setDocs] = useState(initial);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const supabase = createClient();
  async function open(d: Doc) {
    const { data, error } = await supabase.storage.from("documents").createSignedUrl(d.storage_path, 60);
    if (error || !data) { setErr("Couldn't open that file. Try again."); return; }
    window.location.href = data.signedUrl;
  }
  async function del(d: Doc) {
    setErr("");
    const s = await supabase.storage.from("documents").remove([d.storage_path]);
    if (s.error) { setErr("Couldn't delete that file. Try again."); return; }
    await supabase.from("documents").delete().eq("id", d.id);
    await supabase.from("activity_log").insert({ user_id: (await supabase.auth.getUser()).data.user?.id, action: "document_deleted", meta: { kind: d.kind } });
    setDocs(docs.filter(x => x.id !== d.id)); setConfirm(null);
  }
  if (!docs.length) return <p className="note">No documents yet. <a href="/app/credit-report">Upload your credit report</a>.</p>;
  return (
    <div className="stack" style={{ gap: 8 }}>
      {docs.map(d => (
        <div key={d.id} className="row between" style={{ borderTop: "1px solid var(--line)", paddingTop: 8 }}>
          <div><b>{d.kind === "credit_report" ? "Credit report (redacted)" : d.filename}</b><br /><span className="note">{new Date(d.created_at).toLocaleDateString("en-US", { dateStyle: "medium" })} · {d.pages ?? "?"} pages · {d.redaction_method === "automatic" ? `${d.redaction_count} items blacked out automatically` : "blacked out by you"}</span></div>
          <div className="row">
            <button className="btn ghost sm" type="button" onClick={() => open(d)}>Open</button>
            {confirm === d.id
              ? <><button className="btn sm" style={{ background: "var(--risk)" }} type="button" onClick={() => del(d)}>Delete permanently</button><button className="btn ghost sm" type="button" onClick={() => setConfirm(null)}>Keep</button></>
              : <button className="btn ghost sm" type="button" onClick={() => setConfirm(d.id)}>Delete</button>}
          </div>
        </div>
      ))}
      {err && <p className="err">{err}</p>}
    </div>
  );
}
