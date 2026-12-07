// Server-side errors (route handlers, server components, middleware) are logged
// through the same scrubber as browser errors.
import { buildReport, logReport } from "@/lib/errorlog";

export function register() {}

export async function onRequestError(err: unknown, request: { path: string }) {
  const e = err as Error & { digest?: string };
  const r = buildReport({ message: e?.message, digest: e?.digest, stack: e?.stack, path: request?.path }, "server", process.env.NEXT_PUBLIC_APP_ENV || "staging");
  if (r) logReport(r);
}
