#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");

const EXTENSIONS = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"];
const IMPORT_RE =
  /(?:import\s+(?:[\s\S]*?\s+from\s+)?["']([^"']+)["']|require\s*\(\s*["']([^"']+)["']\s*\)|export\s+(?:[\s\S]*?\s+from\s+)?["']([^"']+)["'])/g;
const IGNORE_DIRS = new Set([
  "node_modules",
  ".git",
  "dist",
  "build",
  ".next",
  "coverage",
  "__pycache__",
  ".turbo",
]);

function collectFiles(dir) {
  const results = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith(".") && IGNORE_DIRS.has(entry.name)) continue;
    if (IGNORE_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(full));
    } else if (EXTENSIONS.includes(path.extname(entry.name))) {
      results.push(full);
    }
  }
  return results;
}

function resolveImport(from, specifier) {
  if (!specifier.startsWith(".")) return null;
  const dir = path.dirname(from);
  const target = path.resolve(dir, specifier);
  for (const ext of ["", ...EXTENSIONS]) {
    const candidate = target + ext;
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile())
      return candidate;
  }
  for (const ext of EXTENSIONS) {
    const candidate = path.join(target, "index" + ext);
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function extractImports(filePath) {
  const code = fs.readFileSync(filePath, "utf8");
  const imports = [];
  let match;
  IMPORT_RE.lastIndex = 0;
  while ((match = IMPORT_RE.exec(code)) !== null) {
    const specifier = match[1] || match[2] || match[3];
    if (specifier) {
      const resolved = resolveImport(filePath, specifier);
      if (resolved) imports.push(resolved);
    }
  }
  return imports;
}

function buildGraph(files) {
  const graph = new Map();
  for (const file of files) {
    graph.set(file, extractImports(file));
  }
  return graph;
}

function findCycles(graph) {
  const WHITE = 0,
    GRAY = 1,
    BLACK = 2;
  const color = new Map();
  const parent = new Map();
  const cycles = [];

  for (const node of graph.keys()) color.set(node, WHITE);

  function dfs(u) {
    color.set(u, GRAY);
    const neighbors = graph.get(u) || [];
    for (const v of neighbors) {
      if (!color.has(v)) continue;
      if (color.get(v) === GRAY) {
        const cycle = [v, u];
        let cur = u;
        while (parent.has(cur) && parent.get(cur) !== v) {
          cur = parent.get(cur);
          cycle.push(cur);
        }
        cycles.push(cycle.reverse());
      } else if (color.get(v) === WHITE) {
        parent.set(v, u);
        dfs(v);
      }
    }
    color.set(u, BLACK);
  }

  for (const node of graph.keys()) {
    if (color.get(node) === WHITE) dfs(node);
  }
  return cycles;
}

function dedup(cycles) {
  const seen = new Set();
  return cycles.filter((cycle) => {
    const key = [...cycle].sort().join("\0");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function main() {
  const args = process.argv.slice(2);
  let targetDir = ".";
  let jsonOutput = false;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--json") jsonOutput = true;
    else if (args[i] === "--help" || args[i] === "-h") {
      console.log(`circ-import - Find circular imports in JS/TS projects

Usage: circ-import [directory] [options]

Options:
  --json    Output as JSON
  -h, --help  Show this help

Examples:
  circ-import                 # scan current directory
  circ-import src             # scan src directory
  circ-import --json          # JSON output for CI`);
      process.exit(0);
    } else {
      targetDir = args[i];
    }
  }

  const root = path.resolve(targetDir);
  if (!fs.existsSync(root)) {
    console.error(`Directory not found: ${root}`);
    process.exit(1);
  }

  const files = collectFiles(root);
  const graph = buildGraph(files);
  const rawCycles = findCycles(graph);
  const cycles = dedup(rawCycles);

  if (jsonOutput) {
    const relative = cycles.map((c) =>
      c.map((f) => path.relative(root, f).replace(/\\/g, "/"))
    );
    console.log(JSON.stringify({ cycles: relative, count: relative.length }, null, 2));
    process.exit(cycles.length > 0 ? 1 : 0);
  }

  if (cycles.length === 0) {
    console.log("No circular imports found.");
    process.exit(0);
  }

  console.log(`Found ${cycles.length} circular import(s):\n`);
  for (let i = 0; i < cycles.length; i++) {
    const rel = cycles[i].map((f) =>
      path.relative(root, f).replace(/\\/g, "/")
    );
    console.log(`  ${i + 1}. ${rel.join(" -> ")} -> ${rel[0]}`);
  }
  console.log(
    `\n${cycles.length} cycle(s) detected. Circular imports can cause undefined values at runtime.`
  );
  process.exit(1);
}

main();
