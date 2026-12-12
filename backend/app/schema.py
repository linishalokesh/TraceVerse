"""
Unified Graph JSON schema for TraceVerse.

Every language adapter produces these objects. The 2D Map, Live Replay,
3D Code City, Blast-Radius and AI/RAG modules all read this one format,
so adding a new language never requires UI changes.
"""
from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field

NodeType = Literal["package", "module", "class", "function", "method", "external"]
EdgeType = Literal["contains", "calls", "imports", "inherits"]
BranchType = Literal["if", "elif", "else", "for", "while", "try", "except", "finally", "with", "match", "case", "return", "raise"]


class Metrics(BaseModel):
    loc: int = 0              # total lines in the symbol's range
    sloc: int = 0             # non-blank, non-comment lines
    complexity: int = 1       # McCabe cyclomatic complexity
    num_params: int = 0
    num_branches: int = 0
    fan_in: int = 0           # filled by graph builder: number of callers
    fan_out: int = 0          # filled by graph builder: number of callees


class Branch(BaseModel):
    """A control-flow point inside a function (used by Live Replay)."""
    type: BranchType
    line: int
    end_line: int
    condition: Optional[str] = None   # source text of the test, e.g. "user is None"
    depth: int = 0                    # nesting depth inside the function
    calls: list[str] = Field(default_factory=list)  # raw call names made inside this block


class Node(BaseModel):
    id: str                       # stable unique id, e.g. "shop.services.orders:OrderService.place"
    type: NodeType
    name: str                     # short name, e.g. "place"
    qualname: str                 # dotted name, e.g. "shop.services.orders.OrderService.place"
    language: str = "python"
    file: Optional[str] = None    # path relative to repo root (posix)
    start_line: Optional[int] = None
    end_line: Optional[int] = None
    parent: Optional[str] = None  # id of containing node
    signature: Optional[str] = None
    docstring: Optional[str] = None
    decorators: list[str] = Field(default_factory=list)
    bases: list[str] = Field(default_factory=list)       # for classes
    tags: list[str] = Field(default_factory=list)        # e.g. "entrypoint", "route:GET /users", "async", "test"
    metrics: Metrics = Field(default_factory=Metrics)
    branches: list[Branch] = Field(default_factory=list)
    is_async: bool = False


class Edge(BaseModel):
    id: str
    source: str
    target: str
    type: EdgeType
    line: Optional[int] = None    # first line in source file where the edge originates
    lines: list[int] = Field(default_factory=list)  # every line where this call/import occurs
    count: int = 1                # number of call sites collapsed into this edge
    uncertain: bool = False       # True for dynamic dispatch / heuristic matches
    confidence: float = 1.0       # 1.0 = AST-verified, <1 = heuristic
    reason: Optional[str] = None  # how it was resolved, e.g. "self-method", "import-alias", "name-heuristic"


class FileInfo(BaseModel):
    path: str
    language: str
    loc: int
    parsed: bool                  # True if an adapter produced symbols for it
    error: Optional[str] = None   # syntax error etc.


class GraphStats(BaseModel):
    files: int = 0
    parsed_files: int = 0
    modules: int = 0
    classes: int = 0
    functions: int = 0
    methods: int = 0
    edges: int = 0
    call_edges: int = 0
    uncertain_edges: int = 0
    unresolved_calls: int = 0
    total_loc: int = 0
    languages: dict[str, int] = Field(default_factory=dict)   # language -> file count


class Graph(BaseModel):
    schema_version: str = "1.0"
    repo_id: str
    repo_name: str
    source: str                    # "zip:<name>" / "git:<url>" / "path:<dir>"
    nodes: list[Node]
    edges: list[Edge]
    files: list[FileInfo]
    stats: GraphStats
    unresolved: list[dict] = Field(default_factory=list)   # calls we could not link (external/builtin)
    warnings: list[str] = Field(default_factory=list)
