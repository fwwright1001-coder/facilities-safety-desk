// Written by Claude (Dec 12, 2026). Tag: local-port.
// "npm run auth:local" always put its database on port 54331. Where that port
// is taken or reserved by the system, the database could not start, and the
// launcher printed only "Local auth setup failed." The setting
// AUTH_LOCAL_DB_PORT now chooses another port (unset keeps 54331), and a
// failed start shows the database's own last lines and one hint.
// These tests need no database: the helpers are read directly, the launcher
// as text.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  DEFAULT_AUTH_LOCAL_DB_PORT,
  authLocalDbPort,
  databaseStartFailure,
} from "../../scripts/auth-local-port";

const repo = path.join(__dirname, "..", "..");

test("[local-port guard] without the setting the port stays 54331", () => {
  assert.equal(DEFAULT_AUTH_LOCAL_DB_PORT, 54331);
  assert.equal(authLocalDbPort({}), 54331);
  assert.equal(authLocalDbPort({ AUTH_LOCAL_DB_PORT: "" }), 54331);
  assert.equal(authLocalDbPort({ AUTH_LOCAL_DB_PORT: "  " }), 54331);
});

test("[local-port] AUTH_LOCAL_DB_PORT chooses the port, 1024 to 65535", () => {
  assert.equal(authLocalDbPort({ AUTH_LOCAL_DB_PORT: "55432" }), 55432);
  assert.equal(authLocalDbPort({ AUTH_LOCAL_DB_PORT: " 1024 " }), 1024);
  assert.equal(authLocalDbPort({ AUTH_LOCAL_DB_PORT: "65535" }), 65535);
});

test("[local-port] a value that is no whole number in range is refused with a clear message", () => {
  for (const value of ["1023", "65536", "0", "-5", "5543.2", "1e4", "0x1F90", "northfield", "55432 1"]) {
    assert.throws(
      () => authLocalDbPort({ AUTH_LOCAL_DB_PORT: value }),
      /AUTH_LOCAL_DB_PORT must be a whole number from 1024 to 65535/,
      value,
    );
  }
});

test("[local-port] a failed start shows the database's own lines and one hint", () => {
  const message = databaseStartFailure(55432, [
    "LOG:  starting PostgreSQL\r\n",
    '[STDERR] LOG:  could not bind IPv4 address "127.0.0.1": Permission denied\n',
    "FATAL:  could not create any TCP/IP sockets\n",
  ]);
  assert.match(message, /could not start on 127\.0\.0\.1:55432/);
  assert.match(message, /could not bind IPv4 address "127\.0\.0\.1": Permission denied/);
  assert.match(message, /FATAL: {2}could not create any TCP\/IP sockets/);
  assert.match(message, /port 55432 may be taken by another program or reserved/);
  assert.match(message, /AUTH_LOCAL_DB_PORT/);
  // Only the last eight lines are kept.
  const long = databaseStartFailure(55432, Array.from({ length: 20 }, (_, i) => `line ${i}`));
  assert.doesNotMatch(long, /line 11\b/);
  assert.match(long, /line 12\b/);
  assert.match(long, /line 19\b/);
  // With no lines from the database, the hint still comes.
  assert.match(databaseStartFailure(54331, []), /Hint: port 54331/);
});

test("[local-port] the launcher uses the chosen port everywhere (source check)", () => {
  const launcher = readFileSync(path.join(repo, "scripts", "auth-local.ts"), "utf8");
  assert.match(launcher, /const port = authLocalDbPort\(process\.env\)/);
  assert.doesNotMatch(launcher, /54331/, "a port written into the launcher again");
  assert.match(launcher, /databaseStartFailure\(port, log\)/);
  assert.match(launcher, /@127\.0\.0\.1:\$\{port\}\/postgres/);
  const readme = readFileSync(path.join(repo, "README.md"), "utf8");
  assert.match(readme, /AUTH_LOCAL_DB_PORT/);
});
