import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { reserveCall, DAY_MS } from "../lib/usage.ts";

// In-memory stand-in for the activity_log table, with a tick between every
// database round trip so parallel requests interleave the way real ones do.
type Row = { id: number; user_id: string; action: string; created_at: string; meta: unknown };
function fakeDb(rows: Row[] = [], fail: { insert?: boolean; count?: boolean } = {}) {
  let next = rows.reduce((m, r) => Math.max(m, r.id), 0) + 1;
  const tick = () => new Promise((r) => setImmediate(r));
  return {
    rows,
    from(_t: "activity_log") {
      return {
        select(_c: string, _o?: unknown) {
          const f: ((r: Row) => boolean)[] = [];
          const q: any = {
            eq(k: keyof Row, v: unknown) { f.push((r) => r[k] === v); return q; },
            gte(k: keyof Row, v: string) { f.push((r) => String(r[k]) >= v); return q; },
            lte(k: keyof Row, v: number) { f.push((r) => (r[k] as number) <= v); return q; },
            then(res: (x: unknown) => void, rej: (e: unknown) => void) {
              return tick().then(() => fail.count ? { data: null, error: new Error("down"), count: null } : { data: null, error: null, count: rows.filter((r) => f.every((g) => g(r))).length }).then(res, rej);
            }
          };
          return q;
        },
        insert(row: Record<string, unknown>) {
          return { select: (_c: string) => ({ single: async () => {
            await tick();
            if (fail.insert) return { data: null, error: new Error("down") };
            const r = { id: next++, created_at: new Date().toISOString(), ...row } as Row;
            rows.push(r);
            return { data: { id: r.id }, error: null };
          } }) };
        }
      };
    }
  };
}

test("calls under the cap are reserved and logged before the paid call", async () => {
  const db = fakeDb();
  const r = await reserveCall(db, "u1", "ai_call", 3, { kind: "advisor" });
  assert.equal(r.ok, true);
  assert.equal(db.rows.length, 1);
  assert.deepEqual(db.rows[0].meta, { kind: "advisor" });
});

test("at the cap, a call is refused without adding a row", async () => {
  const now = new Date().toISOString();
  const db = fakeDb([1, 2, 3].map((id) => ({ id, user_id: "u1", action: "ai_call", created_at: now, meta: {} })));
  const r = await reserveCall(db, "u1", "ai_call", 3);
  assert.deepEqual(r, { ok: false, status: 429 });
  assert.equal(db.rows.length, 3);
});

test("a burst of 100 parallel requests gets exactly the daily cap", async () => {
  const db = fakeDb();
  const out = await Promise.all(Array.from({ length: 100 }, () => reserveCall(db, "u1", "ai_call", 60)));
  assert.equal(out.filter((r) => r.ok).length, 60);
  assert.ok(out.filter((r) => !r.ok).every((r) => !r.ok && r.status === 429));
});

test("other people, other actions and calls older than 24 hours do not count", async () => {
  const old = new Date(Date.now() - DAY_MS - 60_000).toISOString();
  const now = new Date().toISOString();
  const db = fakeDb([
    { id: 1, user_id: "u1", action: "ai_call", created_at: old, meta: {} },
    { id: 2, user_id: "u2", action: "ai_call", created_at: now, meta: {} },
    { id: 3, user_id: "u1", action: "voice_call", created_at: now, meta: {} }
  ]);
  assert.equal((await reserveCall(db, "u1", "ai_call", 1)).ok, true);
  assert.deepEqual(await reserveCall(db, "u1", "ai_call", 1), { ok: false, status: 429 });
});

test("if the log cannot be written or read, the paid call is refused", async () => {
  assert.deepEqual(await reserveCall(fakeDb([], { insert: true }), "u1", "ai_call", 5), { ok: false, status: 503 });
  assert.deepEqual(await reserveCall(fakeDb([], { count: true }), "u1", "ai_call", 5), { ok: false, status: 503 });
});

// Static guard: each route that calls a paid API reserves its call first.
const root = join(import.meta.dirname, "..");
const paid = [
  ["app/api/advisor/route.ts", /reserveCall\(/, "https://api.anthropic.com"],
  ["app/api/voice/speak/route.ts", /reserveVoice\(/, "https://api.elevenlabs.io"],
  ["app/api/voice/transcribe/route.ts", /reserveVoice\(/, "https://api.elevenlabs.io"]
] as const;

test("paid API routes reserve the call before making it", () => {
  for (const [file, reserve, host] of paid) {
    const src = readFileSync(join(root, file), "utf8");
    const at = src.search(reserve);
    const call = src.indexOf(host);
    assert.ok(call > 0, `${file} calls ${host}`);
    assert.ok(at > 0 && at < call, `${file} reserves before calling ${host}`);
  }
});
