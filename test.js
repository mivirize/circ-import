#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const TMP = path.join(__dirname, ".test-fixtures");
let passed = 0;
let failed = 0;

function setup(files) {
  fs.rmSync(TMP, { recursive: true, force: true });
  fs.mkdirSync(TMP, { recursive: true });
  for (const [name, content] of Object.entries(files)) {
    const full = path.join(TMP, name);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
  }
}

function run(dir, extraArgs = "") {
  try {
    const out = execSync(`node "${path.join(__dirname, "index.js")}" "${dir}" ${extraArgs}`, {
      encoding: "utf8",
      stdio: ["pipe", "pipe", "pipe"],
    });
    return { code: 0, stdout: out };
  } catch (e) {
    return { code: e.status, stdout: e.stdout || "", stderr: e.stderr || "" };
  }
}

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (e) {
    failed++;
    console.log(`  FAIL  ${name}: ${e.message}`);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg || "Assertion failed");
}

// --- Tests ---

test("no cycles - clean project", () => {
  setup({
    "a.ts": 'import { b } from "./b";',
    "b.ts": 'import { c } from "./c";',
    "c.ts": "export const c = 1;",
  });
  const r = run(TMP);
  assert(r.code === 0, `Expected exit 0, got ${r.code}`);
  assert(r.stdout.includes("No circular"), r.stdout);
});

test("detects simple A -> B -> A cycle", () => {
  setup({
    "a.ts": 'import { b } from "./b";',
    "b.ts": 'import { a } from "./a";',
  });
  const r = run(TMP);
  assert(r.code === 1, `Expected exit 1, got ${r.code}`);
  assert(r.stdout.includes("1 circular"), r.stdout);
});

test("detects A -> B -> C -> A cycle", () => {
  setup({
    "a.ts": 'import { b } from "./b";',
    "b.ts": 'import { c } from "./c";',
    "c.ts": 'import { a } from "./a";',
  });
  const r = run(TMP);
  assert(r.code === 1, `Expected exit 1, got ${r.code}`);
  assert(r.stdout.includes("circular"), r.stdout);
});

test("handles require() syntax", () => {
  setup({
    "a.js": 'const b = require("./b");',
    "b.js": 'const a = require("./a");',
  });
  const r = run(TMP);
  assert(r.code === 1, `Expected exit 1, got ${r.code}`);
});

test("handles re-exports", () => {
  setup({
    "a.ts": 'export { x } from "./b";',
    "b.ts": 'export { y } from "./a";',
  });
  const r = run(TMP);
  assert(r.code === 1, `Expected exit 1, got ${r.code}`);
});

test("ignores node_modules imports", () => {
  setup({
    "a.ts": 'import React from "react";\nimport { b } from "./b";',
    "b.ts": 'import path from "path";',
  });
  const r = run(TMP);
  assert(r.code === 0, `Expected exit 0, got ${r.code}`);
});

test("--json flag outputs valid JSON", () => {
  setup({
    "a.ts": 'import { b } from "./b";',
    "b.ts": 'import { a } from "./a";',
  });
  const r = run(TMP, "--json");
  assert(r.code === 1, `Expected exit 1, got ${r.code}`);
  const parsed = JSON.parse(r.stdout);
  assert(parsed.count === 1, `Expected count 1, got ${parsed.count}`);
  assert(Array.isArray(parsed.cycles), "Expected cycles array");
});

test("resolves index files", () => {
  setup({
    "a.ts": 'import { b } from "./lib";',
    "lib/index.ts": 'import { a } from "../a";\nexport const b = 1;',
  });
  const r = run(TMP);
  assert(r.code === 1, `Expected exit 1, got ${r.code}`);
});

// Cleanup
fs.rmSync(TMP, { recursive: true, force: true });

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
