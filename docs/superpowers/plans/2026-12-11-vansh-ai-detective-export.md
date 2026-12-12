# TraceVerse — Vansh's Modules (RAG, AI Assistant, Code Detective & Exports) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Also apply `superpowers:test-driven-development`, `frontend-design`, `webapp-testing`, and `superpowers:verification-before-completion`. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform Vansh's 3 prototype pages (`AIAssistant.jsx`, `CodeDetective.jsx`, `Reports.jsx`) into production-grade, codebase-grounded features powered by a shared `GraphContext`, deterministic AST-backed RAG, interactive Code Detective challenges + live scanning, and real SVG/PNG/Interactive-HTML/MD/TXT exports.

**Architecture:** Introduce a shared `GraphContext` (`src/context/GraphContext.jsx`) backed by a Unified Graph JSON contract (`nodes`, `edges`, `files`, `workflows`, `districts`) and a deterministic client-side Python/JS parser (`src/utils/codeParser.js`) that optionally calls a FastAPI backend (`VITE_API_URL/api/analyze`) when running and gracefully falls back offline. Build pure, unit-tested engines (`ragEngine.js`, `detectiveAnalyzer.js`, `exportEngine.js`) behind clean interfaces so Astra can verify every algorithm with Node/Vitest tests before wiring them into the existing dark-theme React pages and testing end-to-end in Playwright.

**Tech Stack:** React 19, Vite 8, `lucide-react`, Vitest (dev test runner), `@google/genai` or direct `fetch` to Gemini REST API (with deterministic local fallback), HTML5 Canvas / SVG / Blob APIs.

---

## Global Constraints

- Preserve existing visual aesthetic, CSS variables, and layout patterns in `src/App.css` and `src/pages/*.css`.
- Do NOT break or overwrite Linisha's (`CodeExplorer.jsx`, `ArchitectureMap.jsx`) or Brinda's (`LiveReplay.jsx`, `ImpactAnalysis.jsx`) independent logic except for optional `GraphContext` consumption / navigation hooks in `src/App.jsx`.
- **Accuracy Rule:** Never let an LLM invent architecture edges, functions, or line numbers. Every AI claim in `AIAssistant` must retrieve from `graphData` and cite exact `[file:start_line-end_line]` ranges.
- **Resilience Rule:** All external LLM calls must enforce bounded retries with exponential backoff on HTTP 429/503 and fall back cleanly to deterministic AST-grounded answers if no API key is configured or the network fails.
- **Security Rule:** Never hardcode API keys; read `import.meta.env.VITE_GEMINI_API_KEY` or proxy through `VITE_API_URL` when available.
- Keep `npm run lint` (`oxlint`) and `npm run build` (`vite build`) passing cleanly with zero errors.

## Review Focus

- **Empty or malformed uploaded files:** Uploading a 0-byte file, binary file, or unsupported extension must show a clear user notice without crashing `GraphContext`.
- **LLM API failure / missing key / HTTP 429:** Asking a question in `AIAssistant` without `VITE_GEMINI_API_KEY` or during a rate-limit error must still return a useful AST-grounded local answer with a clear status badge.
- **Dynamic / unresolved calls:** Function calls that cannot be statically resolved (e.g., `getattr(...)` or callbacks) must be flagged `uncertain: true` rather than dropped or hallucinated.
- **Large graph export safety:** Exporting SVG / PNG / Interactive HTML with special characters (`<`, `>`, `&`, quotes) in function names or code snippets must properly XML/HTML-escape strings so exported files never break or execute unintended markup.
- **Zero-issue clean code in Code Detective:** Scanning a clean file with no detected bugs must show an explicit "0 issues — Healthy" state rather than crashing on `selected.line` when `selected` is `null`.

---

## File Structure

- Create: `src/data/sampleGraph.js` — Built-in Unified Graph JSON for a multi-file Python sample repo (`e-commerce-api` / `main.py`, `auth.py`, `orders.py`, `db.py`) so all features work out-of-the-box.
- Create: `src/utils/codeParser.js` — Deterministic client-side Python/JS/TS parser producing Unified Graph JSON (`nodes`, `edges`, `files`, `metrics`, `uncertain` flags) from uploaded files or pasted snippets.
- Create: `src/context/GraphContext.jsx` — React Context sharing `graphData`, `selectedNodeId`, `highlightedLine`, `ingestFile(file)`, `navigateToCode(file, line, nodeId)`, and `backendStatus`.
- Create: `src/utils/ragEngine.js` — Chunk indexer, BM25/keyword + 1-hop call-graph retriever, Gemini API client with retry/backoff, and deterministic local AST-grounded fallback.
- Create: `src/utils/detectiveAnalyzer.js` — Live static code scanner (unused vars, div-by-zero risks, bare excepts, `eval`/SQL-concat smells, high complexity, circular dependencies) + interactive challenge generator from `graphData`.
- Create: `src/utils/exportEngine.js` — Deterministic generators for SVG architecture diagram, 2x HiDPI PNG, standalone Interactive HTML viewer (pan/zoom/search/click-to-inspect), Markdown, TXT, and JSON.
- Create: `tests/ragEngine.test.js`, `tests/detectiveAnalyzer.test.js`, `tests/exportEngine.test.js`, `tests/codeParser.test.js` — Vitest unit tests.
- Modify: `package.json` — Add `vitest` and `jsdom` devDependencies + `"test": "vitest run"` script.
- Modify: `src/App.jsx` — Wrap app in `GraphProvider`, wire `chooseFile` in Overview to `ingestFile`, pass/connect `navigateToCode` so clicking citations jumps into `Code Explorer`, and add `Export` quick action or sync status.
- Modify: `src/pages/CodeExplorer.jsx` — Consume `GraphContext` (`selectedNodeId`, `highlightedLine`) if present so clicking a citation in `AIAssistant` focuses the right file/line/node (backward-compatible with existing demo!).
- Modify: `src/pages/AIAssistant.jsx` & `src/pages/AIAssistant.css` — Real RAG pipeline, retrieved symbol chips, clickable `[file:line]` citation links, "Explain selected symbol" quick action, and online/local-grounded status indicator.
- Modify: `src/pages/CodeDetective.jsx` & `src/pages/CodeDetective.css` — Dual-mode workspace (`Live Repo Scanner` + `Detective Challenges`), interactive editable/selectable file switcher from `graphData.files`, real issue scanning, and challenge quiz with hints & score.
- Modify: `src/pages/Reports.jsx` & `src/pages/Reports.css` — Real codebase-backed report previews + `SVG`, `PNG`, `HTML`, `MD`, `TXT`, `JSON` exports with live SVG diagram preview inside the preview pane.

---

### Task 1: Test Runner Setup & Unified Graph Schema + Client Parser

**Files:**
- Modify: `package.json`
- Create: `src/data/sampleGraph.js`
- Create: `src/utils/codeParser.js`
- Test: `tests/codeParser.test.js`

**Interfaces:**
- Produces `sampleGraph` in `src/data/sampleGraph.js`: `{ project, districts, files, nodes, edges, workflows }`.
- Produces `parseSourceToGraph(filename: string, content: string) -> GraphData` and `mergeBackendOrLocalGraph(file: File, apiUrl?: string) -> Promise<GraphData>` in `src/utils/codeParser.js`.

- [ ] **Step 1: Add `vitest` to `package.json` and create `tests/codeParser.test.js`**
  Write failing tests asserting:
  - `parseSourceToGraph("orders.py", pythonSnippet)` extracts `nodes` with `id`, `label`, `kind`, `file`, `start_line`, `end_line`, `metrics.loc`, `metrics.complexity`.
  - Extracts `edges` between caller and callee with `source`, `target`, `kind`, `line`.
  - Flags dynamic calls (`getattr`, `eval`, `exec`) with `uncertain: true`.
  - Empty content returns empty `nodes`/`edges` without throwing.
- [ ] **Step 2: Run test to verify it fails**
  Run: `npm test`
  Expected: FAIL (`parseSourceToGraph` not found).
- [ ] **Step 3: Implement `src/data/sampleGraph.js` and `src/utils/codeParser.js`**
  Create a rich multi-file Python sample repo in `sampleGraph.js` and implement deterministic Python/JS regex+indentation block parsing in `codeParser.js` (also handling `.zip` rejection notice or plain source files cleanly).
- [ ] **Step 4: Run test to verify it passes**
  Run: `npm test`
  Expected: PASS.

---

### Task 2: Shared `GraphContext` & `App.jsx` / `CodeExplorer.jsx` Sync Hook

**Files:**
- Create: `src/context/GraphContext.jsx`
- Modify: `src/App.jsx:20-75, 54-65, 136-170`
- Modify: `src/pages/CodeExplorer.jsx:98-115`

**Interfaces:**
- Consumes: `sampleGraph`, `parseSourceToGraph`.
- Produces: `useGraph()` returning `{ graphData, setGraphData, activeFile, setActiveFile, selectedNodeId, setSelectedNodeId, activeLine, setActiveLine, ingestFile, navigateToLocation, parseStatus }`.

- [ ] **Step 1: Implement `src/context/GraphContext.jsx`**
  Manage active `graphData`, expose `ingestFile(file)` (handles empty/unsupported files gracefully with status message; tries `VITE_API_URL` if set, otherwise calls `parseSourceToGraph`), and expose `navigateToLocation(file, line, nodeId)` which sets `activeFile`, `activeLine`, `selectedNodeId`, and switches active workspace tab to `"Code Explorer"`.
- [ ] **Step 2: Wire `GraphProvider` in `src/App.jsx` and sync `CodeExplorer.jsx`**
  In `App.jsx`, connect `chooseFile` to `ingestFile(file)` and pass navigation callback into `GraphProvider`. In `CodeExplorer.jsx`, read `graphData`, `activeFile`, `activeLine`, `selectedNodeId` from `useGraph()` when populated so clicking any citation from `AIAssistant` opens the matching code and highlights the exact line.
- [ ] **Step 3: Verify lint & build**
  Run: `npm run lint && npm run build`
  Expected: PASS with 0 errors.

---

### Task 3: Symbol-Grounded RAG Engine & `AIAssistant.jsx`

**Files:**
- Create: `src/utils/ragEngine.js`
- Modify: `src/pages/AIAssistant.jsx`
- Modify: `src/pages/AIAssistant.css`
- Test: `tests/ragEngine.test.js`

**Interfaces:**
- Consumes: `graphData` from `useGraph()`.
- Produces:
  - `buildCodeIndex(graphData) -> CodeChunk[]`
  - `retrieveRelevantContext(query: string, graphData, topK?: number) -> { chunks: CodeChunk[], relatedNodes: string[], relatedEdges: Edge[] }`
  - `askCodeAssistant({ query, graphData, history, apiKey?, fetchFn? }) -> Promise<{ answer: string, citations: Array<{ label: string, file: string, line: number, nodeId?: string }>, mode: "gemini" | "local-ast", retrievedCount: number }>`

- [ ] **Step 1: Write failing tests in `tests/ragEngine.test.js`**
  Assert:
  - `retrieveRelevantContext("How does checkout charge a card?", sampleGraph)` returns the `checkout` and `charge_card` chunks plus their 1-hop connecting edge.
  - `askCodeAssistant` without an API key returns `mode: "local-ast"` with valid `citations` containing real `file` and `line` values from `sampleGraph` (never invented files).
  - `askCodeAssistant` with a mocked `fetchFn` returning HTTP 429 retries up to 2 times and falls back cleanly to `"local-ast"` instead of throwing an unhandled rejection.
  - `askCodeAssistant` with a mocked Gemini 200 JSON response extracts `[file:line]` citations and returns `mode: "gemini"`.
- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/ragEngine.test.js`
  Expected: FAIL.
- [ ] **Step 3: Implement `src/utils/ragEngine.js`**
  Implement AST-chunk indexing, TF/keyword + symbol-name + 1-hop graph neighbor scoring, Gemini REST call (`gemini-2.5-flash` via `fetch` with bounded retry/backoff on 429/503), strict grounding prompt, and deterministic AST-grounded synthesizer fallback.
- [ ] **Step 4: Upgrade `src/pages/AIAssistant.jsx` & `AIAssistant.css`**
  - Replace hardcoded prototype reply with `askCodeAssistant`.
  - Add loading state, `mode` pill (`Gemini RAG` vs `Local AST Mode`), retrieved-context counter (`Grounded in X symbols · Y edges`), clickable citation chips that call `navigateToLocation(c.file, c.line, c.nodeId)`, and dynamic suggested prompts generated from `graphData.nodes`.
- [ ] **Step 5: Run tests**
  Run: `npx vitest run tests/ragEngine.test.js`
  Expected: PASS.

---

### Task 4: Live Static Scanner + Interactive Challenges in `CodeDetective.jsx`

**Files:**
- Create: `src/utils/detectiveAnalyzer.js`
- Modify: `src/pages/CodeDetective.jsx`
- Modify: `src/pages/CodeDetective.css`
- Test: `tests/detectiveAnalyzer.test.js`

**Interfaces:**
- Consumes: `graphData` from `useGraph()`.
- Produces:
  - `analyzeCodeIssues(filename: string, code: string, graphData?) -> Array<{ id: string, type: "Error" | "Warning" | "Info", title: string, line: number, file: string, description: string, fix: string, code: string }>`
  - `generateDetectiveChallenges(graphData) -> Array<{ id: string, kind: "impact" | "trace" | "complexity", question: string, hint: string, options: string[], answerIndex: number, explanation: string, targetFile: string, targetLine: number }>`

- [ ] **Step 1: Write failing tests in `tests/detectiveAnalyzer.test.js`**
  Assert:
  - Detects division by zero risk, bare `except:` / empty `catch`, `eval()` / `exec()`, high complexity/long function, unused variables, and circular dependencies from `graphData.edges`.
  - Returns `[]` cleanly for a clean, well-formed function.
  - `generateDetectiveChallenges(sampleGraph)` produces at least 3 valid multiple-choice challenges whose `answerIndex` is in bounds and `targetLine >= 1`.
- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/detectiveAnalyzer.test.js`
  Expected: FAIL.
- [ ] **Step 3: Implement `src/utils/detectiveAnalyzer.js`**
  Implement deterministic multi-language pattern + graph-cycle + complexity rules and repo-driven challenge synthesis.
- [ ] **Step 4: Upgrade `src/pages/CodeDetective.jsx` & `CodeDetective.css`**
  - Add mode toggle: **Issue Scanner** vs **Detective Challenges**.
  - Allow switching between any file in `graphData.files` OR pasting custom code directly to scan live.
  - Handle 0-issue files gracefully (`selected` nullable, "No issues found" state).
  - In **Detective Challenges** mode, render interactive repo quiz cards with score counter, hint toggle, answer check, and "Inspect in Code Explorer" button.
- [ ] **Step 5: Run tests**
  Run: `npx vitest run tests/detectiveAnalyzer.test.js`
  Expected: PASS.

---

### Task 5: Real Visual & Analytical Exports (`SVG`, `PNG`, `Interactive HTML`, `MD`, `TXT`, `JSON`)

**Files:**
- Create: `src/utils/exportEngine.js`
- Modify: `src/pages/Reports.jsx`
- Modify: `src/pages/Reports.css`
- Test: `tests/exportEngine.test.js`

**Interfaces:**
- Consumes: `graphData`, `analyzeCodeIssues`.
- Produces:
  - `generateArchitectureSvg(graphData) -> string` (valid XML `<svg>` string with escaped labels, grouped districts, node cards, and directed arrow markers)
  - `generateInteractiveHtml(graphData) -> string` (standalone offline `.html` with embedded JSON, search box, click-to-highlight upstream/downstream, and source preview)
  - `generateReportContent({ reportType, graphData, issues, format }) -> string` (for `MD`, `TXT`, `JSON`)
  - `downloadSvg`, `downloadPngFromSvg`, `downloadTextFile` browser helpers.

- [ ] **Step 1: Write failing tests in `tests/exportEngine.test.js`**
  Assert:
  - `generateArchitectureSvg(sampleGraph)` returns valid `<svg ...>...</svg>` containing all node labels and properly XML-escaped special characters (`<script>`, `&`).
  - `generateInteractiveHtml(sampleGraph)` returns a complete `<!DOCTYPE html>` document embedding `sampleGraph.project.name` and escaping `</script>` sequences safely.
  - `generateReportContent` for `MD`, `TXT`, `JSON` includes real function counts, complexity metrics, and detected issues (never `"demonstration report"` placeholder text).
- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/exportEngine.test.js`
  Expected: FAIL.
- [ ] **Step 3: Implement `src/utils/exportEngine.js`**
  Build layered deterministic SVG layout renderer, offscreen canvas 2x PNG exporter, standalone Interactive HTML bundle generator, and real Markdown/TXT/JSON report builders.
- [ ] **Step 4: Upgrade `src/pages/Reports.jsx` & `Reports.css`**
  - Replace hardcoded `"Sample Application"` / `"Prototype Preview"` text with live `graphData` stats and real generated report preview.
  - Support format buttons: `SVG`, `PNG`, `HTML`, `MD`, `TXT`, `JSON`.
  - When `SVG`, `PNG`, or `HTML` is selected, render a live preview of the generated SVG diagram right inside the preview pane!
- [ ] **Step 5: Run tests**
  Run: `npx vitest run tests/exportEngine.test.js`
  Expected: PASS.

---

### Task 6: Full Verification (`vitest`, `oxlint`, `vite build`, & Playwright E2E)

**Files:**
- Verify all modified/created files in `D:\friday\TraceVerse`.

- [ ] **Step 1: Run full unit test suite**
  Run: `npm test`
  Expected: All tests in `tests/*.test.js` PASS.
- [ ] **Step 2: Run linter and production build**
  Run: `npm run lint && npm run build`
  Expected: Zero lint errors and clean `dist/` build.
- [ ] **Step 3: Run browser E2E verification (via `webapp-testing` skill)**
  Start Vite dev server, open in Playwright, and verify with zero console/page errors:
  1. Overview upload/sample loads into `GraphContext`.
  2. `AI Assistant` returns grounded answers with clickable citation chips that navigate to `Code Explorer`.
  3. `Code Detective` scans live files AND completes an interactive Detective Challenge.
  4. `Reports` renders the live SVG preview and triggers valid `SVG`, `PNG`, `HTML`, `MD`, `TXT`, `JSON` downloads.
