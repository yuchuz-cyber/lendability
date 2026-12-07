"use client";
import { useEffect } from "react";
import Link from "next/link";
import { reportClientError } from "@/lib/errorlog";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { reportClientError(error); }, [error]);
  return (
    <main className="wrap" style={{ paddingTop: 40, paddingBottom: 40 }}>
      <h1>Something went wrong</h1>
      <p className="lede">We logged the problem (without any of your personal details). Your saved work is safe. Try again, or <Link href="/contact">tell us what happened</Link>.</p>
      <p style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button className="btn" onClick={() => reset()}>Try again</button>
        <Link className="btn ghost" href="/">Go home</Link>
      </p>
      {error?.digest ? <p className="lede" style={{ fontSize: 12.5 }}>Reference: {error.digest}</p> : null}
    </main>
  );
}
