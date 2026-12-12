import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import { getMigrations } from "better-auth/db/migration";
import { warmAssistant } from "./warm-assistant";
import { authOptions, createAuth } from "../src/lib/auth-config";
import { createPool } from "../src/lib/db/pool";
import { migrate, seed, seedSources } from "./database";
import { authLocalDbPort, databaseStartFailure } from "./auth-local-port";

async function main() {
  if (process.env.VERCEL)
    throw new Error("Local review accounts must not be provisioned on Vercel.");
  const port = authLocalDbPort(process.env);
  await mkdir(".local", { recursive: true });
  if (!existsSync(".env.local"))
    await writeFile(
      ".env.local",
      `DATABASE_URL=postgresql://postgres:local-auth-demo-only@127.0.0.1:${port}/postgres\nBETTER_AUTH_URL=http://127.0.0.1:3103\nBETTER_AUTH_SECRET=${randomBytes(48).toString("base64url")}\n`,
      { flag: "wx", mode: 0o600 },
    );
  process.loadEnvFile(".env.local");
  const url = new URL(process.env.DATABASE_URL!);
  // .env.local written by an earlier start on another port: same own database.
  if (
    url.hostname === "127.0.0.1" &&
    url.password === "local-auth-demo-only" &&
    url.port !== String(port)
  ) {
    url.port = String(port);
    process.env.DATABASE_URL = url.toString();
  }
  if (
    url.hostname !== "127.0.0.1" ||
    url.port !== String(port) ||
    new URL(process.env.BETTER_AUTH_URL!).hostname !== "127.0.0.1"
  )
    throw new Error(
      "Local launcher requires its isolated loopback database and app URL.",
    );
  const directory = path.resolve(".test-db/auth");
  // The database's last messages, shown only if it cannot start.
  const log: string[] = [];
  const keep = (message: unknown) => {
    log.push(String(message));
    if (log.length > 50) log.shift();
  };
  const postgres = new EmbeddedPostgres({
    databaseDir: directory,
    user: "postgres",
    password: "local-auth-demo-only",
    port,
    persistent: true,
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    postgresFlags: ["-c", "listen_addresses=127.0.0.1"],
    onLog: keep,
    onError: keep,
  });
  if (!existsSync(path.join(directory, "PG_VERSION")))
    await postgres.initialise();
  log.length = 0;
  try {
    await postgres.start();
  } catch {
    throw new Error(databaseStartFailure(port, log));
  }
  const pool = createPool();
  let child: ChildProcess | undefined;
  let stopping = false;
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    child?.kill();
    await pool.end();
    await postgres.stop();
  };
  process.once("SIGINT", () => {
    void stop().then(() => process.exit(0));
  });
  process.once("SIGTERM", () => {
    void stop().then(() => process.exit(0));
  });
  try {
    if (process.argv.includes("--generate-schema")) {
      const migration = await getMigrations(authOptions(pool));
      await writeFile(
        "db/migrations/002_better_auth.sql",
        `-- Generated from Better Auth 1.7.16 with the admin plugin and database rate limits.\n${await migration.compileMigrations()}\n`,
        { flag: "wx" },
      );
      console.log("Generated reviewable authentication schema.");
      await stop();
      return;
    }
    await migrate(pool);
    await seed(pool);
    await seedSources(pool);
    const file = ".local/review-accounts.json";
    type Account = {
      email: string;
      name: string;
      role: "admin" | "user";
      password: string;
    };
    let accounts: Account[];
    if (existsSync(file)) accounts = JSON.parse(await readFile(file, "utf8"));
    else {
      accounts = [
        {
          email: "admin@demo.invalid",
          name: "Demo Safety Manager",
          role: "admin",
        },
        {
          email: "employee-a@demo.invalid",
          name: "Demo Employee A",
          role: "user",
        },
        {
          email: "employee-b@demo.invalid",
          name: "Demo Employee B",
          role: "user",
        },
      ].map((a) => ({
        ...a,
        role: a.role as "admin" | "user",
        password: randomBytes(18).toString("base64url"),
      }));
      await writeFile(file, JSON.stringify(accounts, null, 2), {
        flag: "wx",
        mode: 0o600,
      });
    }
    const auth = createAuth(pool);
    for (const account of accounts) {
      const existing = await pool.query(
        'SELECT id FROM "user" WHERE email=$1',
        [account.email],
      );
      if (!existing.rowCount) await auth.api.createUser({ body: account });
    }
    console.log(
      `Isolated auth database ready on 127.0.0.1:${port}. Review credentials are in .local/review-accounts.json (not Git).`,
    );
    if (!process.argv.includes("--db-only")) {
      console.log(
        "Warming the installed assistant model; source search remains available if it is offline.",
      );
      const warmup = warmAssistant();
      const next = path.resolve("node_modules/next/dist/bin/next");
      const code = await new Promise<number>((resolve) => {
        child = spawn(process.execPath, [next, "build"], {
          stdio: "inherit",
          env: process.env,
          windowsHide: true,
        });
        child.on("exit", (c) => resolve(c ?? 1));
      });
      if (code !== 0) throw new Error("Build failed");
      console.log(
        (await warmup)
          ? "Local assistant model is warm."
          : "Starting with source search available; model warmup did not complete.",
      );
      child = spawn(
        process.execPath,
        [next, "start", "--hostname", "127.0.0.1", "--port", "3103"],
        { stdio: "inherit", env: process.env, windowsHide: true },
      );
      child.on("exit", () => {
        void stop();
      });
    }
    await new Promise(() => {});
  } catch (error) {
    await stop();
    throw error;
  }
}
main().catch((error) => {
  console.error(
    error instanceof Error ? error.message : "Local auth setup failed.",
  );
  process.exitCode = 1;
});
