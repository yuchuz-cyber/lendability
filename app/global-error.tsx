"use client";
import { useEffect } from "react";
import { reportClientError } from "@/lib/errorlog";

// Last-resort boundary when the root layout itself fails; must render its own <html>.
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { reportClientError(error); }, [error]);
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", background: "#F6F4EE", color: "#0C241D", margin: 0 }}>
        <main style={{ maxWidth: 640, margin: "0 auto", padding: "48px 16px" }}>
          <h1>Lendability hit a problem</h1>
          <p>We logged it without any of your personal details. Your saved work is safe.</p>
          <p><button onClick={() => reset()} style={{ padding: "9px 14px", borderRadius: 10, border: 0, background: "#0C241D", color: "#fff", fontWeight: 700 }}>Try again</button> <a href="/" style={{ marginLeft: 12 }}>Go home</a></p>
          {error?.digest ? <p style={{ fontSize: 12.5, opacity: 0.7 }}>Reference: {error.digest}</p> : null}
        </main>
      </body>
    </html>
  );
}
