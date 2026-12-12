"""
GraphBuilder: takes per-file ParseResults from any adapter, resolves names across the
whole repository, builds a NetworkX DiGraph, and emits the unified Graph JSON.
"""
from __future__ import annotations

import builtins
from collections import defaultdict
from typing import Optional

import networkx as nx

from app.adapters.base import ParseResult, RawCall, RawImport
from app.schema import Edge, FileInfo, Graph, GraphStats, Node

BUILTINS = set(dir(builtins))
# names too generic to link by heuristic (would create noisy false edges)
GENERIC_NAMES = {
    "get", "set", "run", "add", "update", "append", "pop", "items", "keys", "values", "copy", "close", "open",
    "read", "write", "send", "start", "stop", "format", "join", "split", "strip", "save", "load", "delete",
    "execute", "call", "apply", "process", "handle", "init", "setup", "main", "__init__", "__call__", "commit",
    "find", "filter", "map", "sort", "remove", "clear", "extend", "insert", "index", "count", "encode", "decode",
    "replace", "lower", "upper", "info", "debug", "warning", "error", "exception", "log", "fetch", "create", "next",
}

# A binding in a module's namespace:
#   ("node", node_id)   -> a function/class/module node in the repo
#   ("mod", dotted)     -> a module/package path that may or may not exist as a node (namespace pkgs)
#   ("ext", dotted)     -> external library (numpy, requests, ...)
Binding = tuple[str, str]


class GraphBuilder:
    def __init__(self, repo_id: str, repo_name: str, source: str):
        self.repo_id = repo_id
        self.repo_name = repo_name
        self.source = source
        self.nodes: dict[str, Node] = {}
        self.calls: list[RawCall] = []
        self.imports: list[RawImport] = []
        self.class_attr_types: dict[str, dict[str, str]] = {}
        self.files: list[FileInfo] = []
        self.warnings: list[str] = []
        self.module_names: set[str] = set()
        self._suffix_cache: dict[str, Optional[str]] = {}

    # ----------------------------------------------------------- collect
    def add_file(self, info: FileInfo):
        self.files.append(info)

    def add_result(self, res: ParseResult):
        for n in res.nodes:
            if n.id in self.nodes:
                # same symbol defined twice (e.g. in try/except) -> keep first, remember
                self.warnings.append(f"duplicate symbol {n.id} at {n.file}:{n.start_line} (kept first definition)")
                continue
            self.nodes[n.id] = n
            if n.type == "module":
                self.module_names.add(n.id)
        self.calls.extend(res.calls)
        self.imports.extend(res.imports)
        for k, v in res.class_attr_types.items():
            self.class_attr_types.setdefault(k, {}).update(v)

    # ----------------------------------------------------------- modules
    def resolve_module(self, dotted: str) -> Optional[str]:
        """Exact module match, else unique suffix match (handles src/ layouts & wrapper folders)."""
        if not dotted:
            return None
        if dotted in self.module_names:
            return dotted
        if dotted in self._suffix_cache:
            return self._suffix_cache[dotted]
        cands = sorted((m for m in self.module_names if m.endswith("." + dotted)), key=len)
        result = None
        if len(cands) == 1 or (len(cands) > 1 and len(cands[0]) < len(cands[1])):
            result = cands[0]  # unique, or a clearly-shortest (closest to root) match
        self._suffix_cache[dotted] = result
        return result

    def _is_namespace(self, dotted: str) -> bool:
        if not dotted:
            return False
        pref = dotted + "."
        return any(m.startswith(pref) or ("." + pref) in ("." + m) for m in self.module_names)

    # ----------------------------------------------------------- scopes
    def _build_scopes(self):
        self.scope: dict[str, dict[str, Binding]] = defaultdict(dict)
        # 1. top-level symbols of every module
        for n in self.nodes.values():
            if n.parent in self.module_names and n.type in ("class", "function"):
                self.scope[n.parent][n.name] = ("node", n.id)
        # 2. imports (two passes so `from pkg import X` can follow pkg/__init__ re-exports)
        star_imports: list[tuple[str, str]] = []
        for _ in range(2):
            for imp in self.imports:
                sc = self.scope[imp.module_id]
                if imp.name is None:
                    # import a.b.c  (binds a)   /  import a.b.c as x (binds x -> a.b.c)
                    head = imp.target.split(".")[0]
                    full = head if imp.alias == head else imp.target
                    mid = self.resolve_module(full)
                    if mid:
                        sc[imp.alias] = ("node", mid)
                    elif self._is_namespace(full):
                        sc[imp.alias] = ("mod", full)
                    else:
                        sc[imp.alias] = ("ext", full)
                elif imp.name == "*":
                    mid = self.resolve_module(imp.target)
                    if mid and (imp.module_id, mid) not in star_imports:
                        star_imports.append((imp.module_id, mid))
                else:
                    b = self._resolve_from_import(imp.target, imp.name)
                    if b:
                        sc[imp.alias] = b
            # module-level instances: `service = OrderService()` -> treat `service` like the class for lookups
            for mod in self.module_names:
                for var, t in self.class_attr_types.get(mod, {}).items():
                    if var in self.scope[mod] and self.scope[mod][var][0] == "node":
                        continue
                    r = self._resolve_dotted(mod, t, None)
                    if r and r[0] == "node" and self.nodes.get(r[1]) and self.nodes[r[1]].type == "class":
                        self.scope[mod][var] = ("node", r[1])
        for importer, mid in star_imports:
            for k, v in list(self.scope[mid].items()):
                if not k.startswith("_"):
                    self.scope[importer].setdefault(k, v)

    def _resolve_from_import(self, target: str, name: str) -> Optional[Binding]:
        mid = self.resolve_module(target)
        # from pkg import submodule
        sub = self.resolve_module(f"{target}.{name}") if target else self.resolve_module(name)
        if mid:
            sym = f"{mid}:{name}"
            if sym in self.nodes:
                return ("node", sym)
            reexport = self.scope.get(mid, {}).get(name)
            if reexport:
                return reexport
            if sub:
                return ("node", sub)
            return ("ext", f"{target}.{name}")  # name not found in repo module (could be dynamic)
        if sub:
            return ("node", sub)
        if self._is_namespace(f"{target}.{name}" if target else name):
            return ("mod", f"{target}.{name}" if target else name)
        return ("ext", f"{target}.{name}" if target else name)

    # ----------------------------------------------------------- lookups
    def _enclosing(self, node_id: str, types: tuple[str, ...]) -> Optional[Node]:
        n = self.nodes.get(node_id)
        while n is not None:
            if n.type in types:
                return n
            n = self.nodes.get(n.parent) if n.parent else None
        return None

    def _module_of(self, node_id: str) -> Optional[str]:
        m = self._enclosing(node_id, ("module",))
        return m.id if m else None

    def _class_bases(self, class_id: str) -> list[str]:
        cls = self.nodes.get(class_id)
        if not cls:
            return []
        mod = self._module_of(class_id)
        out = []
        for b in cls.bases:
            r = self._resolve_dotted(mod, b, None)
            if r and r[0] == "node" and self.nodes.get(r[1]) and self.nodes[r[1]].type == "class":
                out.append(r[1])
        return out

    def _class_member(self, class_id: str, name: str, seen: Optional[set] = None) -> Optional[str]:
        seen = seen or set()
        if class_id in seen:
            return None
        seen.add(class_id)
        cand = f"{class_id}.{name}"
        if cand in self.nodes:
            return cand
        for base in self._class_bases(class_id):
            r = self._class_member(base, name, seen)
            if r:
                return r
        return None

    def _attr_type(self, class_id: str, attr: str, seen: Optional[set] = None) -> Optional[str]:
        seen = seen or set()
        if class_id in seen:
            return None
        seen.add(class_id)
        t = self.class_attr_types.get(class_id, {}).get(attr)
        if t:
            r = self._resolve_dotted(self._module_of(class_id), t, None)
            if r and r[0] == "node" and self.nodes.get(r[1]) and self.nodes[r[1]].type == "class":
                return r[1]
        for base in self._class_bases(class_id):
            r = self._attr_type(base, attr, seen)
            if r:
                return r
        return None

    def _member_of(self, binding: Binding, part: str) -> Optional[Binding]:
        kind, val = binding
        if kind == "ext":
            return ("ext", f"{val}.{part}")
        if kind == "mod":
            mid = self.resolve_module(f"{val}.{part}")
            if mid:
                return ("node", mid)
            return ("mod", f"{val}.{part}") if self._is_namespace(f"{val}.{part}") else None
        node = self.nodes.get(val)
        if node is None:
            return None
        if node.type == "module":
            sym = f"{node.id}:{part}"
            if sym in self.nodes:
                return ("node", sym)
            sub = self.resolve_module(f"{node.id}.{part}")
            if sub:
                return ("node", sub)
            re = self.scope.get(node.id, {}).get(part)
            return re
        if node.type == "class":
            m = self._class_member(node.id, part)
            if m:
                return ("node", m)
            t = self._attr_type(node.id, part)
            if t:
                return ("node", t)
            return None
        return None

    def _resolve_dotted(self, module_id: Optional[str], dotted: str, caller_id: Optional[str],
                        receiver_type: Optional[str] = None) -> Optional[Binding]:
        """Resolve dotted text in the context of a caller. Returns final binding or None."""
        if not module_id:
            return None
        parts = dotted.split(".")
        head = parts[0]
        cur: Optional[Binding] = None
        rest = parts[1:]

        if head in ("self", "cls") and caller_id:
            cls = self._enclosing(caller_id, ("class",))
            if cls is None:
                return None
            cur = ("node", cls.id)
            # self.repo.save -> attribute type
            if rest and not self._class_member(cls.id, rest[0]):
                t = self._attr_type(cls.id, rest[0])
                if t:
                    cur, rest = ("node", t), rest[1:]
        elif head == "super()" and caller_id:
            cls = self._enclosing(caller_id, ("class",))
            if cls is None or not rest:
                return None
            for base in self._class_bases(cls.id):
                m = self._class_member(base, rest[0])
                if m:
                    return self._walk(("node", m), rest[1:])
            return ("ext", f"super.{'.'.join(rest)}")
        elif receiver_type and caller_id:
            t = self._resolve_dotted(module_id, receiver_type, None)
            if t and t[0] == "node" and self.nodes.get(t[1]) and self.nodes[t[1]].type == "class":
                cur = t
        if cur is None:
            # nested function in caller scope, then enclosing functions, then module scope
            if caller_id:
                scope_node = self.nodes.get(caller_id)
                while scope_node is not None and scope_node.type in ("function", "method"):
                    cand = f"{scope_node.id}.{head}"
                    if cand in self.nodes:
                        cur = ("node", cand)
                        break
                    scope_node = self.nodes.get(scope_node.parent) if scope_node.parent else None
            if cur is None:
                cur = self.scope.get(module_id, {}).get(head)
            if cur is None:
                if head in BUILTINS:
                    return ("ext", f"builtins.{dotted}")
                return None
        return self._walk(cur, rest)

    def _walk(self, cur: Binding, rest: list[str]) -> Optional[Binding]:
        for p in rest:
            if p.endswith("()"):
                return None
            nxt = self._member_of(cur, p)
            if nxt is None:
                return None
            cur = nxt
        return cur

    # ----------------------------------------------------------- build
    def build(self) -> tuple[Graph, nx.DiGraph]:
        self._add_package_nodes()
        self._build_scopes()

        edges: dict[tuple[str, str, str], Edge] = {}
        unresolved: list[dict] = []

        def add_edge(src, dst, etype, line=None, uncertain=False, conf=1.0, reason=None):
            if src == dst and etype != "calls":
                return
            key = (src, dst, etype)
            e = edges.get(key)
            if e is None:
                edges[key] = Edge(id=f"{etype}:{src}->{dst}", source=src, target=dst, type=etype, line=line,
                                  lines=[line] if line else [], uncertain=uncertain, confidence=conf, reason=reason)
            else:
                e.count += 1
                if line and line not in e.lines:
                    e.lines.append(line)
                # a verified call site upgrades a previously-uncertain edge
                if not uncertain and e.uncertain:
                    e.uncertain, e.confidence, e.reason = False, 1.0, reason

        # contains
        for n in self.nodes.values():
            if n.parent and n.parent in self.nodes:
                add_edge(n.parent, n.id, "contains")

        # imports (module -> module)
        for imp in self.imports:
            tgt = None
            if imp.name and imp.name != "*":
                b = self._resolve_from_import(imp.target, imp.name)
                if b and b[0] == "node":
                    tn = self.nodes[b[1]]
                    tgt = tn.id if tn.type == "module" else self._module_of(tn.id)
            if tgt is None:
                tgt = self.resolve_module(imp.target)
            if tgt and tgt != imp.module_id:
                add_edge(imp.module_id, tgt, "imports", imp.line)

        # inherits
        for n in list(self.nodes.values()):
            if n.type == "class":
                for b in self._class_bases(n.id):
                    add_edge(n.id, b, "inherits", n.start_line)

        # name index for heuristic fallback
        by_name: dict[str, list[str]] = defaultdict(list)
        for n in self.nodes.values():
            if n.type in ("function", "method"):
                by_name[n.name].append(n.id)

        # calls
        for c in self.calls:
            mod = self._module_of(c.caller_id)
            if c.name.endswith("*"):
                # dynamic getattr with a (partly) unknown name -> every matching member, flagged uncertain
                base, _, prefix = c.name[:-1].rpartition(".")
                b = self._resolve_dotted(mod, base, c.caller_id, c.receiver_type) if base else None
                cands = []
                if b and b[0] == "node" and b[1] in self.nodes:
                    owner = self.nodes[b[1]]
                    sep = ":" if owner.type == "module" else "."
                    cands = [n.id for n in self.nodes.values() if n.parent == owner.id
                             and n.type in ("function", "method") and n.name.startswith(prefix)
                             and n.id == f"{owner.id}{sep}{n.name}"]
                for t in cands[:25]:
                    add_edge(c.caller_id, t, "calls", c.line, True, round(1 / max(len(cands), 1), 2), "dynamic-getattr")
                if not cands:
                    unresolved.append({"caller": c.caller_id, "name": c.name, "line": c.line, "kind": "dynamic"})
                continue
            target_id, reason, uncertain, conf = None, None, c.dynamic, 0.6 if c.dynamic else 1.0
            b = None
            if c.name != "<dynamic>":
                b = self._resolve_dotted(mod, c.name, c.caller_id, c.receiver_type)
            if b and b[0] == "node":
                tn = self.nodes[b[1]]
                if tn.type == "class":
                    init = self._class_member(tn.id, "__init__")
                    target_id = init or tn.id
                    reason = "instantiation"
                elif tn.type in ("function", "method"):
                    target_id = tn.id
                    head = c.name.split(".")[0]
                    if head in ("self", "cls"):
                        reason = "self-method"
                    elif head == "super()":
                        reason = "super"
                    elif c.receiver_type:
                        reason = "typed-receiver"
                    elif tn.id.startswith(f"{mod}:"):
                        reason = "local"
                    else:
                        reason = "import"
                else:
                    b = ("ext", c.name)  # called a module object?? treat as unresolved
            if target_id is None and (b is None or b[0] != "ext") and c.name != "<dynamic>":
                # heuristic: method name unique across the repo
                last = c.name.split(".")[-1].rstrip("()")
                cands = by_name.get(last, [])
                if len(cands) == 1 and last not in GENERIC_NAMES and last not in BUILTINS and not last.startswith("__"):
                    target_id, reason, uncertain, conf = cands[0], "name-heuristic", True, 0.5
            if target_id:
                add_edge(c.caller_id, target_id, "calls", c.line, uncertain, conf, reason)
            else:
                kind = "builtin" if (b and b[1].startswith("builtins.")) else "external" if b else (
                    "dynamic" if c.dynamic else "unknown")
                unresolved.append({"caller": c.caller_id, "name": c.name, "line": c.line, "kind": kind})

        # ---- NetworkX graph + fan-in / fan-out
        G = nx.DiGraph()
        for n in self.nodes.values():
            G.add_node(n.id, type=n.type, name=n.name, file=n.file)
        for e in edges.values():
            G.add_edge(e.source, e.target, type=e.type, uncertain=e.uncertain, line=e.line)
        call_in: dict[str, set] = defaultdict(set)
        call_out: dict[str, set] = defaultdict(set)
        for e in edges.values():
            if e.type == "calls":
                call_out[e.source].add(e.target)
                call_in[e.target].add(e.source)
        for n in self.nodes.values():
            n.metrics.fan_in = len(call_in.get(n.id, ()))
            n.metrics.fan_out = len(call_out.get(n.id, ()))
        # functions nobody calls that aren't entrypoints/tests/dunders -> hint for UI
        for n in self.nodes.values():
            if n.type in ("function", "method") and n.metrics.fan_in == 0 and not (
                set(n.tags) & {"entrypoint", "test", "dunder", "property"}
            ) and not n.name.startswith("test"):
                n.tags.append("no-callers")

        edge_list = list(edges.values())
        stats = GraphStats(
            files=len(self.files),
            parsed_files=sum(1 for f in self.files if f.parsed),
            modules=sum(1 for n in self.nodes.values() if n.type == "module"),
            classes=sum(1 for n in self.nodes.values() if n.type == "class"),
            functions=sum(1 for n in self.nodes.values() if n.type == "function"),
            methods=sum(1 for n in self.nodes.values() if n.type == "method"),
            edges=len(edge_list),
            call_edges=sum(1 for e in edge_list if e.type == "calls"),
            uncertain_edges=sum(1 for e in edge_list if e.uncertain),
            unresolved_calls=len(unresolved),
            total_loc=sum(f.loc for f in self.files),
            languages=dict(_count(f.language for f in self.files)),
        )
        graph = Graph(
            repo_id=self.repo_id, repo_name=self.repo_name, source=self.source,
            nodes=list(self.nodes.values()), edges=edge_list, files=self.files, stats=stats,
            unresolved=unresolved[:5000], warnings=self.warnings[:200],
        )
        return graph, G

    def _add_package_nodes(self):
        """Directory nodes so the UI can cluster / drill down (pkg:shop/services)."""
        dirs: set[str] = set()
        for n in list(self.nodes.values()):
            if n.type == "module" and n.file and "/" in n.file:
                d = n.file.rsplit("/", 1)[0]
                parts = d.split("/")
                for i in range(1, len(parts) + 1):
                    dirs.add("/".join(parts[:i]))
                n.parent = f"pkg:{d}"
        for d in sorted(dirs):
            pid = f"pkg:{d}"
            parent = f"pkg:{d.rsplit('/', 1)[0]}" if "/" in d else None
            mods = [n for n in self.nodes.values() if n.type == "module" and n.file and n.file.startswith(d + "/")]
            node = Node(id=pid, type="package", name=d.split("/")[-1], qualname=d.replace("/", "."),
                        language="", file=d, parent=parent)
            node.metrics.loc = sum(m.metrics.loc for m in mods)
            node.metrics.sloc = sum(m.metrics.sloc for m in mods)
            node.metrics.complexity = sum(m.metrics.complexity for m in mods) or 1
            self.nodes[pid] = node


def _count(it):
    d: dict[str, int] = defaultdict(int)
    for x in it:
        d[x] += 1
    return d
