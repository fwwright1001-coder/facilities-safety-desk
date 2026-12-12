// Every server route refuses a caller who is not signed in, or is on the short
// list of exceptions below, each with its reason. The test finds the route
// files itself (every route.ts under src/app/api), so a new route is checked
// the day it is added: it must refuse with 401 "Sign in to continue.", or be
// added to the list with a reason.
//
// No database and no key are needed. Nothing here signs in: a caller with no
// cookie, and a caller whose cookie the sign-in library does not know, must
// both be refused before any database query. The database address is set to
// a port where nothing answers, so a route that skipped its check would fail
// on it (and this test with it) instead of reading a real database.
// Made-up values only (Northfield, example addresses).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const BASE = "http://127.0.0.1:3997";
process.env.DATABASE_URL = "postgresql://guard:guard@127.0.0.1:9/route_guard_unreachable";
delete process.env.DATABASE_URL_UNPOOLED;
process.env.BETTER_AUTH_SECRET = "route-guard-test-secret-northfield-000000";
process.env.BETTER_AUTH_URL = BASE;
// With authenticators switched on, "two-factor/enable" reaches its sign-in
// check instead of answering "Not found".
process.env.AUTH_MFA_ENABLED = "1";

const API = path.resolve("src/app/api");
const METHODS = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"] as const;
const SIGN_IN_REFUSAL = "Sign in to continue.";

// Routes that are open on purpose. Key: the route file below src/app/api and
// the method. Each needs its reason.
const OPEN_ROUTES: Record<string, string> = {
  "recovery/route.ts POST":
    "Redeems a one-time recovery link. A person uses it exactly when they cannot sign in; the link's own token is the check, and a request without one is refused (tested below).",
};

// The sign-in library's own addresses, under auth/[...all]. The route itself
// answers "Not found" for any address not in its two lists (tested below).
// Every listed address must refuse a caller who is not signed in, except:
const OPEN_AUTH_ADDRESSES: Record<string, string> = {
  "POST sign-in/email": "Signing in itself: the caller has no session yet.",
  "POST sign-out": "Ends a session; without one there is nothing to end.",
  "POST two-factor/verify-totp":
    "The second step of signing in, with an authenticator code. The sign-in library checks its own short-lived cookie from the first step.",
  "POST two-factor/verify-backup-code":
    "The second step of signing in, with a backup code; checked like the one above.",
};
const AUTH_ROUTE = "auth/[...all]/route.ts";

function routeFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return routeFiles(full);
    return /^route\.(ts|tsx|js|mjs)$/.test(entry.name) ? [full] : [];
  });
}
const relative = (file: string) => path.relative(API, file).split(path.sep).join("/");
const FILES = routeFiles(API).map(relative).sort();

// The address and the dynamic parts ([id]) of a route file, with made-up values.
function addressOf(file: string) {
  const params: Record<string, string> = {};
  const parts = file
    .split("/")
    .slice(0, -1)
    .map((part) => {
      const dynamic = part.match(/^\[(\.\.\.)?(\w+)\]$/);
      if (!dynamic) return part;
      params[dynamic[2]] = "00000000-0000-4000-8000-000000000001";
      return params[dynamic[2]];
    });
  return { url: `${BASE}/api/${parts.join("/")}`, params };
}

function request(method: string, url: string, withCookie: boolean) {
  const headers: Record<string, string> = { origin: BASE };
  if (withCookie) headers.cookie = "better-auth.session_token=not-a-real-session.northfield";
  const body = ["GET", "HEAD"].includes(method) ? undefined : "{}";
  if (body) headers["content-type"] = "application/json";
  return new Request(url, { method, headers, body });
}

type Handler = (request: Request, context: { params: Promise<Record<string, string>> }) => Promise<Response>;
async function handlers(file: string) {
  const mod = (await import(pathToFileURL(path.join(API, file)).href)) as Record<string, unknown>;
  return METHODS.filter((m) => typeof mod[m] === "function").map((m) => [m, mod[m] as Handler] as const);
}

// The two callers who are not signed in: no cookie at all, and a cookie that
// the sign-in library does not know (its session lookup answers "none").
async function standInSessionLookup() {
  const { auth } = await import("../src/lib/auth");
  const api = auth().api as unknown as { getSession: (input: unknown) => Promise<unknown> };
  let lookups = 0;
  api.getSession = async () => {
    lookups++;
    return null;
  };
  return () => lookups;
}

async function assertRefused(label: string, response: Response) {
  const text = await response.text();
  assert.equal(response.status, 401, `${label} answered ${response.status} instead of 401: ${text.slice(0, 200)}`);
  assert.equal(JSON.parse(text).error, SIGN_IN_REFUSAL, `${label}: ${text.slice(0, 200)}`);
}

test("the route files are found", () => {
  assert.ok(FILES.includes("ask/route.ts"), `found: ${FILES.join(", ")}`);
  assert.ok(FILES.includes(AUTH_ROUTE));
  assert.ok(FILES.length >= 10, `only ${FILES.length} route files found`);
});

test("every route refuses a caller who is not signed in, unless listed as open with a reason", { timeout: 60_000 }, async () => {
  const lookups = await standInSessionLookup();
  let checked = 0;
  for (const file of FILES) {
    if (file === AUTH_ROUTE) continue;
    const { url, params } = addressOf(file);
    const found = await handlers(file);
    assert.ok(found.length > 0, `${file} exports no request handler`);
    for (const [method, handler] of found) {
      if (`${file} ${method}` in OPEN_ROUTES) continue;
      for (const withCookie of [false, true]) {
        const label = `${method} ${file} (${withCookie ? "unknown cookie" : "no cookie"})`;
        await assertRefused(label, await handler(request(method, url, withCookie), { params: Promise.resolve(params) }));
        checked++;
      }
    }
  }
  assert.ok(checked >= 20, `only ${checked} refusals checked`);
  console.log(`route guard: ${FILES.length} route files, ${checked} refusals checked`);
  // The cookie cases did reach the sign-in check.
  assert.ok(lookups() > 0);
});

test("every address of the sign-in route refuses a caller who is not signed in, unless listed as open", { timeout: 60_000 }, async () => {
  await standInSessionLookup();
  const source = readFileSync(path.join(API, AUTH_ROUTE), "utf8");
  const list = (name: string) => {
    const match = source.match(new RegExp(`const ${name} = new Set\\(\\[([^\\]]*)\\]\\)`));
    assert.ok(match, `${name} not found in ${AUTH_ROUTE}`);
    return [...match[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  };
  const addresses = [
    ...list("GET_ROUTES").map((a) => `GET ${a}`),
    ...list("POST_ROUTES").map((a) => `POST ${a}`),
  ];
  assert.ok(addresses.length >= 4);
  const mod = (await import(pathToFileURL(path.join(API, AUTH_ROUTE)).href)) as Record<string, Handler>;
  const params = { all: [] as unknown as string };
  for (const entry of addresses) {
    if (entry in OPEN_AUTH_ADDRESSES) continue;
    const [method, address] = entry.split(" ");
    for (const withCookie of [false, true]) {
      const response = await mod[method](request(method, `${BASE}/api/auth/${address}`, withCookie), {
        params: Promise.resolve(params),
      });
      await assertRefused(`${entry} (${withCookie ? "unknown cookie" : "no cookie"})`, response);
    }
  }
  // An address outside the two lists is not passed on to the sign-in library.
  for (const method of ["GET", "POST"]) {
    const response = await mod[method](request(method, `${BASE}/api/auth/admin/list-users`, false), {
      params: Promise.resolve(params),
    });
    assert.equal(response.status, 404, `${method} admin/list-users`);
  }
  // Each open address still exists, so that the list does not keep a stale entry.
  for (const entry of Object.keys(OPEN_AUTH_ADDRESSES))
    assert.ok(addresses.includes(entry), `${entry} is listed as open but the route no longer has it`);
});

test("each open route still exists, has its reason, and refuses a request without its token", async () => {
  for (const [key, reason] of Object.entries({ ...OPEN_ROUTES, ...OPEN_AUTH_ADDRESSES })) {
    assert.ok(reason.length > 15, `${key} has no reason`);
  }
  for (const key of Object.keys(OPEN_ROUTES)) {
    const [file, method] = key.split(" ");
    assert.ok(FILES.includes(file), `${file} is listed as open but does not exist`);
    assert.ok((await handlers(file)).some(([m]) => m === method), `${key} is listed as open but has no such handler`);
  }
  const { POST } = (await import(pathToFileURL(path.join(API, "recovery/route.ts")).href)) as Record<string, Handler>;
  const response = await POST(request("POST", `${BASE}/api/recovery`, false), { params: Promise.resolve({}) });
  assert.equal(response.status, 400);
});
