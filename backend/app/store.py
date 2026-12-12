"""
In-memory repo store with JSON persistence on disk (survives server restarts).
Teammates' modules (impact analyzer, tracer, RAG) can import `store` and use
`store.get(repo_id).nx` (NetworkX DiGraph) and `.graph` (Graph JSON model).
"""
from __future__ import annotations

import json
import shutil
import threading
from dataclasses import dataclass, field
from pathlib import Path
from typing import Optional

import networkx as nx

from app.ingestion import DATA_DIR
from app.schema import Graph


@dataclass
class Repo:
    repo_id: str
    root: Path                 # folder containing the source code
    graph: Graph
    nx: nx.DiGraph
    node_index: dict = field(default_factory=dict)  # id -> Node

    def __post_init__(self):
        self.node_index = {n.id: n for n in self.graph.nodes}


def graph_to_nx(graph: Graph) -> nx.DiGraph:
    G = nx.DiGraph()
    for n in graph.nodes:
        G.add_node(n.id, type=n.type, name=n.name, file=n.file)
    for e in graph.edges:
        G.add_edge(e.source, e.target, type=e.type, uncertain=e.uncertain, line=e.line)
    return G


class RepoStore:
    def __init__(self):
        self._repos: dict[str, Repo] = {}
        self._lock = threading.Lock()

    def put(self, repo_id: str, root: Path, graph: Graph, G: nx.DiGraph) -> Repo:
        repo = Repo(repo_id, root, graph, G)
        base = DATA_DIR / "repos" / repo_id
        base.mkdir(parents=True, exist_ok=True)
        (base / "graph.json").write_text(graph.model_dump_json())
        (base / "meta.json").write_text(json.dumps({"root": str(root)}))
        with self._lock:
            self._repos[repo_id] = repo
        return repo

    def get(self, repo_id: str) -> Optional[Repo]:
        with self._lock:
            r = self._repos.get(repo_id)
        if r:
            return r
        return self._load(repo_id)

    def _load(self, repo_id: str) -> Optional[Repo]:
        if not repo_id.isalnum():
            return None
        base = DATA_DIR / "repos" / repo_id
        gp, mp = base / "graph.json", base / "meta.json"
        if not gp.exists() or not mp.exists():
            return None
        graph = Graph.model_validate_json(gp.read_text())
        root = Path(json.loads(mp.read_text())["root"])
        repo = Repo(repo_id, root, graph, graph_to_nx(graph))
        with self._lock:
            self._repos[repo_id] = repo
        return repo

    def list(self) -> list[dict]:
        out = []
        repos_dir = DATA_DIR / "repos"
        if repos_dir.exists():
            for d in sorted(repos_dir.iterdir(), key=lambda p: p.stat().st_mtime, reverse=True):
                r = self.get(d.name)
                if r:
                    out.append({"repo_id": r.repo_id, "repo_name": r.graph.repo_name,
                                "source": r.graph.source, "stats": r.graph.stats.model_dump()})
        return out

    def delete(self, repo_id: str) -> bool:
        with self._lock:
            self._repos.pop(repo_id, None)
        base = DATA_DIR / "repos" / repo_id
        if repo_id.isalnum() and base.exists():
            shutil.rmtree(base, ignore_errors=True)
            return True
        return False


store = RepoStore()
