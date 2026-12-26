// Daily caps on paid API calls (Claude, ElevenLabs), safe under bursts.
//
// The old routes counted today's calls, made the paid call, then logged it.
// Fifty requests sent at once all saw the same count and all went through.
// Now the call is logged first (the reservation), and the request may go on
// only if its reservation is within the first `limit` of the last 24 hours,
// ordered by row id. Parallel requests therefore get exactly `limit` passes.
// Investors cannot delete or edit activity rows (no such policies), so a
// reservation cannot be undone to dodge the cap.

export const DAY_MS = 864e5;

type Res<T> = PromiseLike<{ data: T | null; error: unknown; count?: number | null }>;
// The few query-builder calls used below, so tests can pass a fake client.
export type UsageDb = {
  from(table: "activity_log"): {
    select(cols: string, opts?: { count: "exact"; head: true }): any;
    insert(row: Record<string, unknown>): { select(cols: string): { single(): Res<{ id: number }> } };
  };
};

export type Reservation = { ok: true; id: number } | { ok: false; status: 429 | 503 };

export async function reserveCall(db: UsageDb, userId: string, action: string, limit: number, meta: Record<string, unknown> = {}, now = Date.now()): Promise<Reservation> {
  const since = new Date(now - DAY_MS).toISOString();
  // Cheap early refusal once the cap is reached, without adding a row.
  const pre = await db.from("activity_log").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("action", action).gte("created_at", since);
  if (pre.error) return { ok: false, status: 503 };
  if ((pre.count ?? 0) >= limit) return { ok: false, status: 429 };

  const ins = await db.from("activity_log").insert({ user_id: userId, action, meta }).select("id").single();
  if (ins.error || !ins.data) return { ok: false, status: 503 };
  const id = ins.data.id;

  // Rank of this reservation among today's calls, counting itself.
  const rank = await db.from("activity_log").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("action", action).gte("created_at", since).lte("id", id);
  if (rank.error) return { ok: false, status: 503 };
  if ((rank.count ?? Infinity) > limit) return { ok: false, status: 429 };
  return { ok: true, id };
}
