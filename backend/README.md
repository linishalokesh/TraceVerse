# TraceVerse — Core Backend (Joshitha)

FastAPI + repository ingestion + Python AST parser + NetworkX graph → **one unified Graph JSON**
that the 2D map, Live Replay, 3D Code City, Blast-Radius and AI modules all read.

```
ZIP / Git URL ──► ingestion.py ──► adapters/python_adapter.py (ast) ──► graph_builder.py (NetworkX) ──► Graph JSON ──► REST
                  scan + detect      symbols, calls, imports,              resolve names repo-wide,
                  language           branches, line ranges, metrics        edges, fan-in/out, packages
```

## Run it

```bash
# macOS / Linux
./run.sh
# Windows
run.bat
```
or manually:
```bash
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
Open **http://localhost:8000/docs** — interactive Swagger UI to try every route.

Quick test:
```bash
curl -X POST localhost:8000/api/repos/git -H "content-type: application/json" \
     -d '{"url":"https://github.com/psf/requests"}'
pytest -q                                        # 5 tests on sample_repo/
python -m app.cli sample_repo graph.json         # dump Graph JSON without the server
```

`sample_graph.json` is a ready-made output from `sample_repo/` — teammates can build UI against it before the backend is running.

Tested on: requests (~1 s), flask (~1 s), fastapi (1.2k files, ~6 s), django (3k files / 560k LOC, ~30 s).

## Project layout

| File | What it does |
|---|---|
| `app/schema.py` | Pydantic models for the Graph JSON (**the contract with the frontend**) |
| `app/adapters/base.py` | `LanguageAdapter` contract — add Java/JS/COBOL by subclassing |
| `app/adapters/python_adapter.py` | `ast`-based parser: modules, classes, functions, methods, imports, calls, if/elif/else/loop/try branches, LOC, cyclomatic complexity, routes |
| `app/graph_builder.py` | Resolves calls across files (imports, aliases, relative imports, `self.x`, inheritance, typed vars, re-exports), builds NetworkX graph |
| `app/ingestion.py` | ZIP upload (zip-slip safe), `git clone --depth 1`, folder scan, language detection |
| `app/store.py` | Keeps graphs in memory + `data/repos/<id>/graph.json` on disk |
| `app/main.py` | REST routes |

## API (all JSON)

| Method & path | Use |
|---|---|
| `POST /api/repos/upload` (multipart `file=repo.zip`) | Ingest a ZIP → `{repo_id, stats}` |
| `POST /api/repos/git` `{url, branch?}` | Clone + ingest a Git repo |
| `POST /api/repos/local` `{path}` | Dev only: analyze a folder on this machine |
| `GET /api/repos` / `GET /api/repos/{id}` / `DELETE /api/repos/{id}` | List / summary / remove |
| `GET /api/repos/{id}/graph?level=full\|module\|package&edge_types=calls,imports&include_tests=false` | **Main Graph JSON.** Use `level=module` or `package` for big repos (auto-clustering) |
| `GET /api/repos/{id}/files` | Folder tree for the sidebar |
| `GET /api/repos/{id}/file?path=shop/api.py` | File source for Monaco + its symbols |
| `GET /api/repos/{id}/node?id=<node id>` | Node detail: code snippet, callers, callees, children, external calls |
| `GET /api/repos/{id}/locate?path=..&line=21` | Code → map sync: innermost symbol (and branch) at a line |
| `GET /api/repos/{id}/search?q=order` | Symbol search |
| `GET /api/repos/{id}/subgraph?id=..&depth=2&direction=in\|out\|both` | Neighbourhood / drill-down |
| `GET /api/repos/{id}/entrypoints` | Routes (`@app.get`…), `main()`, `if __name__ == "__main__"` modules |

## Graph JSON shape

```jsonc
{
  "schema_version": "1.0", "repo_id": "1c70…", "repo_name": "shop", "source": "zip:shop.zip",
  "stats": { "files": 11, "classes": 5, "functions": 9, "methods": 9, "call_edges": 21, "uncertain_edges": 2, ... },
  "nodes": [{
    "id": "shop.services.orders:OrderService.place",   // module ids have no ':'; packages are "pkg:shop/services"
    "type": "method",                                  // package | module | class | function | method
    "name": "place", "qualname": "shop.services.orders.OrderService.place",
    "file": "shop/services/orders.py", "start_line": 17, "end_line": 29,   // → Monaco highlight
    "parent": "shop.services.orders:OrderService",
    "signature": "def place(self, user_id: int, items: list) -> Order",
    "tags": ["route:POST /orders", "entrypoint", "async", "test", "no-callers", ...],
    "metrics": { "loc": 13, "sloc": 13, "complexity": 3, "num_params": 2, "fan_in": 3, "fan_out": 7 },  // → 3D city
    "branches": [                                                                                      // → Live Replay
      { "type": "if",   "line": 20, "end_line": 21, "condition": "total > 1000", "depth": 0, "calls": ["pricing.apply_discount"] },
      { "type": "elif", "line": 22, "end_line": 23, "condition": "total < 10",   "depth": 0, "calls": ["self.log"] },
      { "type": "else", "line": 24, ... }
    ]
  }],
  "edges": [{
    "id": "calls:shop.api:pay->shop.services.payments:pay_card",
    "source": "shop.api:pay", "target": "shop.services.payments:pay_card",
    "type": "calls",                 // contains | calls | imports | inherits
    "line": 31, "lines": [31], "count": 1,
    "uncertain": true, "confidence": 0.5,
    "reason": "dynamic-getattr"      // self-method | import | local | instantiation | typed-receiver | super | name-heuristic | dynamic-getattr
  }],
  "files": [{ "path": "shop/api.py", "language": "python", "loc": 33, "parsed": true, "error": null }],
  "unresolved": [{ "caller": "...", "name": "sqlite3.connect", "line": 6, "kind": "external" }]
}
```

## Notes for teammates

- **Linisha (frontend):** nodes/edges map directly to React Flow (`id`, `source`, `target`). Click node → `file` + `start_line/end_line` to Monaco. Cursor move in Monaco → `/locate`. Draw `uncertain` edges dashed.
- **Brinda (replay / city / blast radius):** `branches[]` gives if/elif/else/loop/try points with conditions and the calls inside each. `metrics.loc` / `complexity` size the 3D buildings. For blast radius: `from app.store import store; G = store.get(repo_id).nx` then `nx.ancestors(G_calls, id)` / `nx.descendants(...)` (filter edges where `type == "calls"`), or use `/subgraph?direction=in`.
- **Vansh (RAG / AI):** every node has `qualname`, `signature`, `docstring`, `file`, line range; `/node?id=` returns the exact code — chunk by node, cite `file:start-end`.

## Accuracy notes

Edges come only from the AST. When a call can't be proven statically it is either flagged (`uncertain: true`, e.g. `getattr(payments, f"pay_{m}")` → links to every `pay_*` with confidence 0.5; or a unique-name match with `name-heuristic`, confidence 0.5) or listed in `unresolved` (builtins, third-party libraries, unknown receivers). Nothing is guessed silently.
