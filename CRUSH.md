# CRUSH.md

Repository: mcp-switch (TypeScript, ES modules, Node 18+)

Build/lint/test
- Install: npm install
- Build: npm run build (tsc → dist)
- Dev (watch): npm run dev (tsx --watch src/server.ts)
- Start (prod): npm start (build then node dist/server.js)
- Type-check only: npx tsc -p tsconfig.json --noEmit
- Lint: No linter configured. If adding ESLint/Prettier, prefer eslint-config-standard + @typescript-eslint; record commands here.
- Tests: No framework configured. If adding Vitest or Jest, define scripts (e.g., "test", "test:watch", "test -t <name>" for single test) and document them here. For now, tests are N/A.

Single test guidance (when tests exist)
- Vitest: npx vitest run -t "<test name>" or npx vitest run path/to/file.test.ts -t "<name>"
- Jest: npx jest -t "<test name>" or npx jest path/to/file.test.ts -t "<name>"

Project conventions
- Modules: "type": "module"; use ESM imports/exports.
- Imports: absolute for Node built-ins; relative within src; group as: node core, third-party, internal; keep side-effect imports minimal.
- Formatting: 2 spaces, LF, semicolons optional; prefer Prettier defaults if added. Keep line width ~100.
- Types: strict TypeScript enabled; avoid any; prefer unknown + narrowing; enable declaration/source maps in build.
- Naming: camelCase for variables/functions, PascalCase for types/classes, UPPER_SNAKE for constants; file names kebab-case.ts.
- Errors: throw Error (or custom) with actionable messages; never swallow; attach cause where useful: new Error(msg, { cause }); return typed Results for recoverable cases.
- Async: always await promises; wrap top-level awaits in try/catch; avoid unhandled rejections.
- Environment: do not commit secrets; use .env (see .env.example); read via process.env; validate at startup and fail fast.
- Logging: keep stdout minimal; prefer structured messages; no token values in logs.
- HTTP/Express: validate inputs; set CORS carefully; handle JSON parsing errors; return consistent error shapes.

Useful scripts
- OAuth auth flows: npm run auth:google, npm run auth:github (opens browser; stores tokens locally)
- Health check (if implemented): curl http://localhost:8042/health

Adding tooling (optional)
- ESLint: npx eslint --init (TS + ESM), script: "lint": "eslint ."
- Prettier: npm i -D prettier; script: "format": "prettier --write ."
- Vitest: npm i -D vitest tsx @vitest/coverage-v8; scripts: "test": "vitest", "test:run": "vitest run"

External rules
- No Cursor or Copilot rule files found (no .cursor/rules/, .cursorrules, or .github/copilot-instructions.md).