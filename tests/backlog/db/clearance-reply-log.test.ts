// Written by Claude (Dec 3, 2026) for the final version of pull request 22.
// Tag: clearance-log, the part that needs a database. A known gap named in
// the text of pull request 22: "A question about one person that says only
// 'he' or 'she' gets the right refusal, but its words stay in the question
// log." Here the question goes through the ask route and the row is read
// from question_log: a question that gets the clearance reply is stored as
// the fixed placeholder, like a question the rules turn away as personal
// (safety-502). The account stays on the row, so both limits still count it.
// The rule itself, and what this change costs: tests/backlog/clearance-reply-log.test.ts.
// The accepted cost: it also takes the words of some questions that hold
// nothing personal (named in the test "[clearance-log cost]" there).
// Throw-away PostgreSQL (see _db.ts), made-up accounts (Northfield). No model
// key and no embeddings key is set, and a request that tried to leave this
// process would fail the test.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { Pool } from "pg";
import { account, startDatabase, stopDatabase } from "./_db";
import { auth } from "../../../src/lib/auth";
import { POST as ask } from "../../../src/app/api/ask/route";

const PLACEHOLDER = "[personal question, text not kept]";
const SHE = "She had a near miss on the forklift. Does she need retraining before she goes back to work?";
const NAMED = "Pat had a near miss on the forklift. Does Pat need retraining before going back to work?";
const ORDINARY = "How often does a forklift need inspection?";
const BADGE = "I forgot my badge. Can I still get back to work in the lab?";

let pool: Pool;
let session: unknown = null;
const realFetch = globalThis.fetch;
const api = () => auth().api as unknown as { getSession: (input: unknown) => Promise<unknown> };

before(async () => {
  pool = await startDatabase();
  api().getSession = async () => session;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    throw new Error(`unexpected request to ${url}`);
  }) as typeof fetch;
}, { timeout: 120_000 });

after(async () => {
  globalThis.fetch = realFetch;
  await stopDatabase();
});

const post = (question: string) =>
  ask(
    new Request("http://127.0.0.1:3996/api/ask", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: "fsa.session_token=t" },
      body: JSON.stringify({ question }),
    }),
  );
const rows = async (who: string) =>
  (
    await pool.query(
      "SELECT question, asked_by, scope_rule, answered FROM question_log WHERE asked_by=$1 ORDER BY asked_at, id",
      [who],
    )
  ).rows as { question: string; asked_by: string | null; scope_rule: string | null; answered: boolean }[];

test("[clearance-log] a question that gets the clearance reply is stored without its words", { timeout: 60_000 }, async () => {
  session = await account(pool, "northfield-clearance", "user");
  for (const q of [SHE, NAMED]) {
    const r = await post(q);
    assert.equal(r.status, 200, await r.clone().text());
    const body = (await r.json()) as { answered: boolean; message: string };
    assert.equal(body.answered, false, q);
    assert.match(body.message, /do not establish an individual's clearance to work/, q);
  }
  const logged = await rows("northfield-clearance");
  assert.equal(logged.length, 2);
  for (const row of logged) {
    assert.equal(row.question, PLACEHOLDER);
    assert.equal(row.scope_rule, "individual");
    assert.equal(row.answered, false);
    // The account stays on the row: the hourly ceiling and the daily limit count it.
    assert.equal(row.asked_by, "northfield-clearance");
  }
  const all = (await pool.query("SELECT question FROM question_log")).rows.map((r: { question: string }) => r.question).join("\n");
  assert.doesNotMatch(all, /near miss|retraining|\bPat\b/);
});

test("[clearance-log guard] a question that a guide answers, and one that is not covered, keep their words", { timeout: 60_000 }, async () => {
  session = await account(pool, "northfield-plain", "user");
  for (const q of [ORDINARY, BADGE]) assert.equal((await post(q)).status, 200);
  const logged = await rows("northfield-plain");
  assert.deepEqual(logged.map((r) => r.question).sort(), [BADGE, ORDINARY].sort());
  for (const row of logged) assert.equal(row.scope_rule, null);
});
