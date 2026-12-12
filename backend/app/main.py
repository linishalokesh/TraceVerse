"""
TraceVerse core backend — FastAPI app.

Run:  uvicorn app.main:app --reload --port 8000
Docs: http://localhost:8000/docs
"""
from __future__ import annotations

import os
import shutil
import tempfile
from collections import defaultdict
from pathlib import Path
from typing import Literal, Optional

import networkx as nx
from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from app.ingestion import (DATA_DIR, IngestError, analyze, build_file_tree, clone_git, extract_zip, new_repo_dir,
                           read_text)
from app.store import Repo, store

app = FastAPI(
    title="TraceVerse Core API",
    version="1.0.0",
    description="Repository ingestion, AST parsing and unified Graph JSON for TraceVerse.",
)

_origins = os.environ.get("TRACEVERSE_CORS", "*")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in _origins.split(",")] if _origins != "*" else ["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


# ------------------------------------------------------------------ helpers
def _repo_or_404(repo_id: str) -> Repo:
    r = store.get(repo_id)
    if r is None:
        raise HTTPException(404, f"repo {repo_id} not found")
    return r


def _summary(repo: Repo) -> dict:
    g = repo.graph
    return {"repo_id": g.repo_id, "repo_name": g.repo_name, "source": g.source, "stats": g.stats.model_dump(),
            "warnings": g.warnings[:20]}


def _ingest(repo_id: str, root: Path, name: str, source: str) -> dict:
    try:
        graph, G = analyze(root, repo_id, name, source)
    except IngestError as e:
        raise HTTPException(400, str(e))
    repo = store.put(repo_id, root, graph, G)
    return _summary(repo)


def _safe_file(repo: Repo, rel: str) -> Path:
    p = (repo.root / rel).resolve()
    if not str(p).startswith(str(repo.root.resolve()) + os.sep) or not p.is_file():
        raise HTTPException(404, "file not found")
    return p


# ------------------------------------------------------------------ ingestion
class GitRequest(BaseModel):
    url: str
    branch: Optional[str] = None


class LocalRequest(BaseModel):
    path: str


@app.get("/api/health")
def health():
    return {"status": "ok", "languages": ["python"], "schema_version": "1.0"}


@app.post("/api/repos/upload", summary="Upload a ZIP of a repository")
def upload_zip(file: UploadFile = File(...)):
    if not (file.filename or "").lower().endswith(".zip"):
        raise HTTPException(400, "Please upload a .zip file")
    repo_id, base = new_repo_dir()
    with tempfile.NamedTemporaryFile(delete=False, suffix=".zip", dir=base) as tmp:
        shutil.copyfileobj(file.file, tmp)
        tmp_path = Path(tmp.name)
    try:
        root = extract_zip(tmp_path, base / "src")
    except IngestError as e:
        shutil.rmtree(base, ignore_errors=True)
        raise HTTPException(400, str(e))
    finally:
        tmp_path.unlink(missing_ok=True)
    name = Path(file.filename).stem
    return _ingest(repo_id, root, name, f"zip:{file.filename}")


@app.post("/api/repos/git", summary="Clone a public Git repository by URL")
def ingest_git(req: GitRequest):
    repo_id, base = new_repo_dir()
    try:
        root = clone_git(req.url, base / "src" / "repo", req.branch)
    except IngestError as e:
        shutil.rmtree(base, ignore_errors=True)
        raise HTTPException(400, str(e))
    name = req.url.rstrip("/").split("/")[-1].removesuffix(".git")
    return _ingest(repo_id, root, name, f"git:{req.url}")


@app.post("/api/repos/local", summary="(dev only) Analyze a folder on the server machine")
def ingest_local(req: LocalRequest):
    if os.environ.get("TRACEVERSE_ALLOW_LOCAL", "1") != "1":
        raise HTTPException(403, "local ingestion disabled")
    root = Path(req.path).expanduser().resolve()
    if not root.is_dir():
        raise HTTPException(400, "path is not a directory")
    repo_id, base = new_repo_dir()
    return _ingest(repo_id, root, root.name, f"path:{root}")


@app.get("/api/repos")
def list_repos():
    return store.list()


@app.get("/api/repos/{repo_id}")
def repo_summary(repo_id: str):
    return _summary(_repo_or_404(repo_id))


@app.delete("/api/repos/{repo_id}")
def delete_repo(repo_id: str):
    if not store.delete(repo_id):
        raise HTTPException(404, "repo not found")
    return {"deleted": repo_id}


# ------------------------------------------------------------------ graph
@app.get("/api/repos/{repo_id}/graph", summary="Unified Graph JSON (nodes, edges, files, stats)")
def get_graph(
    repo_id: str,
    level: Literal["full", "module", "package"] = "full",
    edge_types: Optional[str] = Query(None, description="comma list: contains,calls,imports,inherits"),
    include_tests: bool = True,
):
    repo = _repo_or_404(repo_id)
    g = repo.graph
    wanted = set(edge_types.split(",")) if edge_types else None
    if level == "full":
        nodes = g.nodes
        if not include_tests:
            test_mods = {n.id for n in nodes if n.type == "module" and "test" in n.tags}
            nodes = [n for n in nodes if n.id not in test_mods and not _under(repo, n.id, test_mods)]
        ids = {n.id for n in nodes}
        edges = [e for e in g.edges if e.source in ids and e.target in ids and (not wanted or e.type in wanted)]
        out = g.model_dump()
        out["nodes"] = [n.model_dump() for n in nodes]
        out["edges"] = [e.model_dump() for e in edges]
        out["level"] = "full"
        return out
    return _aggregate(repo, level, wanted, include_tests)


def _under(repo: Repo, node_id: str, ancestors: set) -> bool:
    n = repo.node_index.get(node_id)
    while n is not None and n.parent:
        if n.parent in ancestors:
            return True
        n = repo.node_index.get(n.parent)
    return False


def _ancestor(repo: Repo, node_id: str, level: str) -> Optional[str]:
    """Map any node to its containing module (or package)."""
    n = repo.node_index.get(node_id)
    target_types = ("module",) if level == "module" else ("package",)
    last_module = None
    while n is not None:
        if n.type == "module":
            last_module = n.id
        if n.type in target_types:
            return n.id
        n = repo.node_index.get(n.parent) if n.parent else None
    return last_module  # root-level modules have no package


def _aggregate(repo: Repo, level: str, wanted: Optional[set], include_tests: bool) -> dict:
    g = repo.graph
    keep_types = {"module", "package"} if level == "module" else {"package"}
    nodes = [n for n in g.nodes if n.type in keep_types or (level == "package" and n.type == "module" and not n.parent)]
    if not include_tests:
        nodes = [n for n in nodes if "test" not in n.tags]
    ids = {n.id for n in nodes}
    agg: dict[tuple, dict] = {}
    for e in g.edges:
        if e.type == "contains" or (wanted and e.type not in wanted):
            continue
        s, t = _ancestor(repo, e.source, level), _ancestor(repo, e.target, level)
        if not s or not t or s == t or s not in ids or t not in ids:
            continue
        key = (s, t, e.type)
        a = agg.setdefault(key, {"id": f"{e.type}:{s}->{t}", "source": s, "target": t, "type": e.type,
                                 "count": 0, "uncertain": True, "confidence": 0.0, "line": None, "lines": []})
        a["count"] += e.count
        a["uncertain"] = a["uncertain"] and e.uncertain
        a["confidence"] = max(a["confidence"], e.confidence)
    contains = [{"id": f"contains:{n.parent}->{n.id}", "source": n.parent, "target": n.id, "type": "contains",
                 "count": 1, "uncertain": False, "confidence": 1.0, "line": None, "lines": []}
                for n in nodes if n.parent in ids and (not wanted or "contains" in wanted)]
    out = g.model_dump(exclude={"nodes", "edges"})
    out["nodes"] = [n.model_dump(exclude={"branches"}) for n in nodes]
    out["edges"] = contains + list(agg.values())
    out["level"] = level
    return out


@app.get("/api/repos/{repo_id}/files", summary="Folder tree for the sidebar")
def file_tree(repo_id: str):
    repo = _repo_or_404(repo_id)
    return build_file_tree(repo.graph.files)


@app.get("/api/repos/{repo_id}/file", summary="Raw source of one file (for Monaco) + its symbols")
def get_file(repo_id: str, path: str):
    repo = _repo_or_404(repo_id)
    p = _safe_file(repo, path)
    symbols = [
        {"id": n.id, "type": n.type, "name": n.name, "start_line": n.start_line, "end_line": n.end_line}
        for n in repo.graph.nodes if n.file == path and n.type in ("class", "function", "method")
    ]
    lang = next((f.language for f in repo.graph.files if f.path == path), "plaintext")
    return {"path": path, "language": lang, "content": read_text(p), "symbols": symbols}


@app.get("/api/repos/{repo_id}/node", summary="Full details for one node: source, callers, callees")
def get_node(repo_id: str, id: str):
    repo = _repo_or_404(repo_id)
    n = repo.node_index.get(id)
    if n is None:
        raise HTTPException(404, "node not found")
    G = repo.nx
    callers, callees, children = [], [], []
    for src, _, d in G.in_edges(id, data=True):
        if d.get("type") == "calls":
            callers.append(_brief(repo, src, d))
    for _, dst, d in G.out_edges(id, data=True):
        if d.get("type") == "calls":
            callees.append(_brief(repo, dst, d))
        elif d.get("type") == "contains":
            children.append(_brief(repo, dst, d))
    code = None
    if n.file and n.start_line and n.type in ("class", "function", "method"):
        try:
            lines = read_text(_safe_file(repo, n.file)).splitlines()
            code = "\n".join(lines[n.start_line - 1: n.end_line])
        except HTTPException:
            pass
    unresolved = [u for u in repo.graph.unresolved if u["caller"] == id]
    return {"node": n.model_dump(), "code": code, "callers": callers, "callees": callees, "children": children,
            "external_calls": unresolved}


def _brief(repo: Repo, nid: str, edge: dict) -> dict:
    n = repo.node_index.get(nid)
    return {"id": nid, "name": n.name if n else nid, "type": n.type if n else None, "file": n.file if n else None,
            "start_line": n.start_line if n else None, "line": edge.get("line"), "uncertain": edge.get("uncertain", False)}


@app.get("/api/repos/{repo_id}/locate", summary="Code -> map sync: innermost symbol at file:line")
def locate(repo_id: str, path: str, line: int):
    repo = _repo_or_404(repo_id)
    best = None
    for n in repo.graph.nodes:
        if n.file == path and n.start_line and n.end_line and n.start_line <= line <= n.end_line and n.type != "package":
            if best is None or (n.end_line - n.start_line) < (best.end_line - best.start_line):
                best = n
    if best is None:
        raise HTTPException(404, "no symbol at that location")
    branch = None
    for b in best.branches:
        if b.line <= line <= b.end_line and (branch is None or b.depth >= branch.depth):
            branch = b
    return {"node": best.model_dump(exclude={"branches"}), "branch": branch.model_dump() if branch else None}


@app.get("/api/repos/{repo_id}/search", summary="Find symbols by name")
def search(repo_id: str, q: str, limit: int = 30, types: Optional[str] = None):
    repo = _repo_or_404(repo_id)
    ql = q.lower()
    allowed = set(types.split(",")) if types else {"module", "class", "function", "method"}
    hits = []
    for n in repo.graph.nodes:
        if n.type not in allowed:
            continue
        name, qual = n.name.lower(), n.qualname.lower()
        if ql in qual:
            score = 0 if name == ql else 1 if name.startswith(ql) else 2 if ql in name else 3
            hits.append((score, len(qual), n))
    hits.sort(key=lambda h: (h[0], h[1]))
    return [{"id": n.id, "type": n.type, "name": n.name, "qualname": n.qualname, "file": n.file,
             "start_line": n.start_line, "end_line": n.end_line} for _, _, n in hits[:limit]]


@app.get("/api/repos/{repo_id}/subgraph", summary="Neighbourhood of a node (drill-down / focus view)")
def subgraph(repo_id: str, id: str, depth: int = 1, direction: Literal["both", "in", "out"] = "both",
             edge_types: str = "calls"):
    repo = _repo_or_404(repo_id)
    if id not in repo.node_index:
        raise HTTPException(404, "node not found")
    types = set(edge_types.split(","))
    H = repo.nx.edge_subgraph([(u, v) for u, v, d in repo.nx.edges(data=True) if d.get("type") in types]).copy()
    if id not in H:
        H.add_node(id)
    if direction == "out":
        keep = set(nx.single_source_shortest_path_length(H, id, cutoff=depth))
    elif direction == "in":
        keep = set(nx.single_source_shortest_path_length(H.reverse(copy=False), id, cutoff=depth))
    else:
        keep = set(nx.single_source_shortest_path_length(H.to_undirected(as_view=True), id, cutoff=depth))
    nodes = [repo.node_index[i].model_dump() for i in keep if i in repo.node_index]
    edges = [e.model_dump() for e in repo.graph.edges if e.source in keep and e.target in keep and e.type in types]
    return {"center": id, "nodes": nodes, "edges": edges}


@app.get("/api/repos/{repo_id}/entrypoints", summary="Routes, main functions, __main__ modules")
def entrypoints(repo_id: str):
    repo = _repo_or_404(repo_id)
    return [{"id": n.id, "type": n.type, "name": n.name, "file": n.file, "start_line": n.start_line,
             "tags": n.tags} for n in repo.graph.nodes if "entrypoint" in n.tags]


@app.get("/")
def root():
    return {"name": "TraceVerse Core API", "docs": "/docs", "data_dir": str(DATA_DIR)}
