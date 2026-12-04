// Guard for backlog row plat-14 (Next.js at 16.4.6 or later). The test [plat-14] reads only
// package.json, so a change of the two version numbers without a fresh lock file passed it and
// looked finished. This guard fails then: package-lock.json must name the same Next.js version
// as package.json, in its first entry and in the entry of the package itself, and the same holds
// for eslint-config-next. package.json pins both versions exactly, so the texts must be equal.
// A source check: it reads two files and starts nothing. Written by Claude (Dec 3, 2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

const root = path.join(__dirname, "..", "..");
const json = (name: string) => JSON.parse(readFileSync(path.join(root, name), "utf8"));

type Versions = Record<string, string>;
type Lock = { packages: Record<string, { version?: string; dependencies?: Versions; devDependencies?: Versions }> };

test("[plat-14 guard] the lock file names the same Next.js version as package.json (source check)", () => {
  const pkg = json("package.json") as { dependencies: Versions; devDependencies: Versions };
  const lock = json("package-lock.json") as Lock;
  const first = lock.packages[""];
  const next = pkg.dependencies.next;
  const eslintConfig = pkg.devDependencies["eslint-config-next"];
  assert.equal(first.dependencies?.next, next, "the first entry of the lock file names another next than package.json");
  assert.equal(lock.packages["node_modules/next"]?.version, next, "the lock file holds another next than package.json names: make a fresh lock file");
  assert.equal(first.devDependencies?.["eslint-config-next"], eslintConfig, "the first entry of the lock file names another eslint-config-next than package.json");
  assert.equal(lock.packages["node_modules/eslint-config-next"]?.version, eslintConfig, "the lock file holds another eslint-config-next than package.json names: make a fresh lock file");
});
