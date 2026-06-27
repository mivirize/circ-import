# circ-import

Find circular imports in JavaScript and TypeScript projects. Zero dependencies.

[![npm version](https://img.shields.io/npm/v/circ-import)](https://www.npmjs.com/package/circ-import)
[![license](https://img.shields.io/npm/l/circ-import)](https://github.com/fan-tech-org/circ-import/blob/main/LICENSE)

Circular imports cause `undefined` values at runtime and subtle initialization bugs. This tool scans your project and reports every import cycle in seconds.

## Install

```bash
npm install -g circ-import
```

Or run directly:

```bash
npx circ-import
```

## Usage

```bash
# Scan current directory
circ-import

# Scan a specific directory
circ-import src

# JSON output (for CI pipelines)
circ-import --json
```

### Output

```
Found 2 circular import(s):

  1. src/auth/login.ts -> src/auth/session.ts -> src/auth/login.ts
  2. src/api/client.ts -> src/api/interceptor.ts -> src/api/client.ts

2 cycle(s) detected. Circular imports can cause undefined values at runtime.
```

### JSON output

```json
{
  "cycles": [
    ["src/auth/login.ts", "src/auth/session.ts"],
    ["src/api/client.ts", "src/api/interceptor.ts"]
  ],
  "count": 2
}
```

Exit code `1` when cycles are found, `0` when clean.

## What it detects

- ES module `import` / `export ... from`
- CommonJS `require()`
- Relative imports only (ignores `node_modules` packages)
- Resolves `index.ts` / `index.js` barrel files
- Handles `.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, `.cjs`

## CI integration

```yaml
# GitHub Actions
- run: npx circ-import src
```

```json
// package.json
{
  "scripts": {
    "lint:cycles": "circ-import src"
  }
}
```

## Why not madge?

| | circ-import | madge |
|---|---|---|
| Dependencies | 0 | 10+ |
| Install size | ~8 KB | ~2 MB |
| Setup | None | Requires config |
| Speed | Fast (native fs) | Slower (webpack resolver) |

## License

MIT
