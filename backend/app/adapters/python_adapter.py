"""
Python adapter: deterministic symbol / call / import / branch extraction using the
standard-library `ast` module. No LLM involved anywhere.
"""
from __future__ import annotations

import ast
from typing import Optional, Union

from app.adapters.base import LanguageAdapter, ParseResult, RawCall, RawImport
from app.schema import Branch, Metrics, Node

FuncDef = Union[ast.FunctionDef, ast.AsyncFunctionDef]

DYNAMIC_CALLS = {"getattr", "eval", "exec", "__import__", "import_module", "globals", "locals", "setattr"}
ROUTE_METHODS = {"get", "post", "put", "delete", "patch", "head", "options", "route", "api_route", "websocket"}


def _sloc(lines: list[str]) -> int:
    n = 0
    for ln in lines:
        s = ln.strip()
        if s and not s.startswith("#"):
            n += 1
    return n


def dotted_name(expr: ast.AST) -> tuple[Optional[str], bool]:
    """Turn a call's func expression into dotted text. Returns (name, is_dynamic)."""
    if isinstance(expr, ast.Name):
        return expr.id, False
    if isinstance(expr, ast.Attribute):
        base, dyn = dotted_name(expr.value)
        if base is None:
            return None, True
        return f"{base}.{expr.attr}", dyn
    if isinstance(expr, ast.Call):
        # super().method(), foo().bar()
        if isinstance(expr.func, ast.Name) and expr.func.id == "super":
            return "super()", False
        inner, _ = dotted_name(expr.func)
        return (f"{inner}()" if inner else None), True
    if isinstance(expr, (ast.Subscript, ast.Lambda)):
        return None, True
    return None, True


def _annotation_name(ann: Optional[ast.AST]) -> Optional[str]:
    """Extract a type name from an annotation: Foo, mod.Foo, Optional[Foo], 'Foo'."""
    if ann is None:
        return None
    if isinstance(ann, ast.Constant) and isinstance(ann.value, str):
        return ann.value.strip()
    if isinstance(ann, (ast.Name, ast.Attribute)):
        name, _ = dotted_name(ann)
        return name
    if isinstance(ann, ast.Subscript):
        base, _ = dotted_name(ann.value)
        if base and base.split(".")[-1] in {"Optional", "Annotated"}:
            inner = ann.slice
            if isinstance(inner, ast.Tuple) and inner.elts:
                inner = inner.elts[0]
            return _annotation_name(inner)
    if isinstance(ann, ast.BinOp) and isinstance(ann.op, ast.BitOr):  # Foo | None
        for side in (ann.left, ann.right):
            n = _annotation_name(side)
            if n and n != "None":
                return n
    return None


def _constructor_type(value: ast.AST) -> Optional[str]:
    """x = Foo(...) -> 'Foo' (only if name looks like a class: Capitalised last part)."""
    if isinstance(value, ast.Call):
        name, dyn = dotted_name(value.func)
        if name and not dyn and name.split(".")[-1][:1].isupper():
            return name
    return None


def cyclomatic_complexity(node: ast.AST) -> int:
    """McCabe complexity of a function body, not descending into nested defs/classes."""
    cc = 1
    stack = list(ast.iter_child_nodes(node))
    while stack:
        n = stack.pop()
        if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef, ast.Lambda)):
            continue
        if isinstance(n, (ast.If, ast.For, ast.AsyncFor, ast.While, ast.IfExp, ast.ExceptHandler, ast.Assert)):
            cc += 1
        elif isinstance(n, ast.BoolOp):
            cc += len(n.values) - 1
        elif isinstance(n, ast.comprehension):
            cc += 1 + len(n.ifs)
        elif hasattr(ast, "match_case") and isinstance(n, ast.match_case):
            cc += 1
        stack.extend(ast.iter_child_nodes(n))
    return cc


class _CallCollector(ast.NodeVisitor):
    """Collects calls inside an expression/statement, skipping nested defs and lambdas."""

    def __init__(self):
        self.calls: list[tuple[str, int, bool]] = []

    def visit_FunctionDef(self, node):  # nested function: its calls belong to it
        pass

    visit_AsyncFunctionDef = visit_FunctionDef
    visit_ClassDef = visit_FunctionDef

    def visit_Lambda(self, node):
        self.generic_visit(node)  # lambda bodies are attributed to the enclosing function

    def visit_Call(self, node: ast.Call):
        name, dyn = dotted_name(node.func)
        if name is None:
            name, dyn = "<dynamic>", True
        last = name.split(".")[-1]
        if last in DYNAMIC_CALLS:
            dyn = True
            # getattr(obj, "name")(...) can't be resolved statically; keep the record for flags
        self.calls.append((name, node.lineno, dyn))
        # getattr(obj, "name") / getattr(obj, f"prefix_{x}") -> record a dynamic candidate call
        if name == "getattr" and len(node.args) >= 2:
            base, bdyn = dotted_name(node.args[0])
            a = node.args[1]
            if base and not bdyn:
                if isinstance(a, ast.Constant) and isinstance(a.value, str):
                    self.calls.append((f"{base}.{a.value}", node.lineno, True))
                elif isinstance(a, ast.JoinedStr) and a.values and isinstance(a.values[0], ast.Constant):
                    self.calls.append((f"{base}.{a.values[0].value}*", node.lineno, True))
                else:
                    self.calls.append((f"{base}.*", node.lineno, True))
        self.generic_visit(node)


def _calls_in(nodes: list[ast.AST]) -> list[tuple[str, int, bool]]:
    c = _CallCollector()
    for n in nodes:
        c.visit(n)
    return c.calls


class PythonAdapter(LanguageAdapter):
    language = "python"
    extensions = (".py",)

    def module_name_for(self, rel_path: str) -> str:
        stem = rel_path[:-3] if rel_path.endswith(".py") else rel_path
        parts = stem.split("/")
        if parts[-1] == "__init__":
            parts = parts[:-1]
        return ".".join(parts) or "__root__"

    # ------------------------------------------------------------------ parse
    def parse_file(self, rel_path: str, source: str, module_name: str) -> ParseResult:
        res = ParseResult()
        lines = source.splitlines()
        try:
            tree = ast.parse(source, filename=rel_path, type_comments=False)
        except SyntaxError as e:
            res.error = f"SyntaxError line {e.lineno}: {e.msg}"
            res.nodes.append(self._module_node(module_name, rel_path, lines, error=True))
            return res

        self._lines = lines
        self._rel = rel_path
        self._mod = module_name
        self._is_pkg = rel_path.endswith("__init__.py")
        self._res = res

        mod_node = self._module_node(module_name, rel_path, lines)
        mod_doc = ast.get_docstring(tree)
        mod_node.docstring = mod_doc[:400] if mod_doc else None
        res.nodes.append(mod_node)

        # module-level code (excluding defs) -> calls attributed to module
        top_level_other = []
        for stmt in tree.body:
            if isinstance(stmt, (ast.FunctionDef, ast.AsyncFunctionDef)):
                self._visit_function(stmt, parent_id=module_name, qual_prefix="", class_id=None)
            elif isinstance(stmt, ast.ClassDef):
                self._visit_class(stmt, parent_id=module_name, qual_prefix="")
            elif isinstance(stmt, (ast.Import, ast.ImportFrom)):
                self._record_import(stmt)
            else:
                if self._is_main_guard(stmt):
                    mod_node.tags.append("entrypoint")
                    mod_node.tags.append("__main__")
                top_level_other.append(stmt)
                # imports inside if/try at module level (e.g. try: import x except ImportError)
                for sub in ast.walk(stmt):
                    if isinstance(sub, (ast.Import, ast.ImportFrom)):
                        self._record_import(sub)
                # defs nested in module-level if/try blocks (e.g. platform-specific functions)
                for d in self._direct_nested_defs([stmt]):
                    if isinstance(d, ast.ClassDef):
                        self._visit_class(d, parent_id=module_name, qual_prefix="")
                    else:
                        self._visit_function(d, parent_id=module_name, qual_prefix="", class_id=None)

        local_types = self._local_types(top_level_other)
        if local_types:
            # module-level instances, e.g. `service = OrderService(...)`; keyed by module id
            res.class_attr_types[module_name] = dict(local_types)
        for name, line, dyn in _calls_in(top_level_other):
            res.calls.append(self._mk_call(module_name, name, line, dyn, local_types))

        mod_node.metrics.complexity = cyclomatic_complexity(ast.Module(body=top_level_other, type_ignores=[]))
        # roll up child complexity so the 3D city can size modules
        mod_node.metrics.complexity += sum(
            n.metrics.complexity for n in res.nodes if n.type in ("function", "method") and n.id != module_name
        )
        mod_node.metrics.num_branches = sum(len(n.branches) for n in res.nodes)
        for n in res.nodes:
            if n.type == "class":
                n.metrics.complexity = sum(
                    m.metrics.complexity for m in res.nodes if m.parent == n.id and m.type == "method"
                ) or 1
        return res

    # --------------------------------------------------------------- helpers
    def _module_node(self, module_name: str, rel_path: str, lines: list[str], error: bool = False) -> Node:
        tags = ["package-init"] if rel_path.endswith("__init__.py") else []
        if error:
            tags.append("parse-error")
        if "/tests/" in f"/{rel_path}" or rel_path.split("/")[-1].startswith("test_"):
            tags.append("test")
        return Node(
            id=module_name,
            type="module",
            name=module_name.split(".")[-1],
            qualname=module_name,
            file=rel_path,
            start_line=1,
            end_line=max(len(lines), 1),
            parent=None,
            tags=tags,
            metrics=Metrics(loc=len(lines), sloc=_sloc(lines)),
        )

    @staticmethod
    def _is_main_guard(stmt: ast.stmt) -> bool:
        if not isinstance(stmt, ast.If):
            return False
        t = stmt.test
        return (
            isinstance(t, ast.Compare)
            and isinstance(t.left, ast.Name)
            and t.left.id == "__name__"
            and any(isinstance(c, ast.Constant) and c.value == "__main__" for c in t.comparators)
        )

    def _segment(self, node: ast.AST, limit: int = 160) -> str:
        try:
            s = ast.unparse(node)
        except Exception:
            s = ""
        s = " ".join(s.split())
        return s if len(s) <= limit else s[: limit - 1] + "…"

    def _record_import(self, stmt: Union[ast.Import, ast.ImportFrom]):
        if isinstance(stmt, ast.Import):
            for a in stmt.names:
                # `import a.b.c` binds `a`; `import a.b as x` binds x -> a.b
                if a.asname:
                    self._res.imports.append(RawImport(self._mod, a.name, None, a.asname, stmt.lineno))
                else:
                    self._res.imports.append(RawImport(self._mod, a.name, None, a.name.split(".")[0], stmt.lineno))
            return
        level = stmt.level or 0
        base = stmt.module or ""
        if level:
            pkg_parts = self._mod.split(".") if self._is_pkg else self._mod.split(".")[:-1]
            if level > 1:
                pkg_parts = pkg_parts[: len(pkg_parts) - (level - 1)] if len(pkg_parts) >= level - 1 else []
            base = ".".join([p for p in pkg_parts if p] + ([stmt.module] if stmt.module else []))
        for a in stmt.names:
            if a.name == "*":
                self._res.imports.append(RawImport(self._mod, base, "*", "*", stmt.lineno, level))
            else:
                self._res.imports.append(RawImport(self._mod, base, a.name, a.asname or a.name, stmt.lineno, level))

    def _local_types(self, body: list[ast.AST], params: Optional[ast.arguments] = None) -> dict[str, str]:
        """Infer var -> type for `x = Foo()`, `x: Foo = ...`, and annotated params."""
        types: dict[str, str] = {}
        if params is not None:
            for a in params.posonlyargs + params.args + params.kwonlyargs:
                t = _annotation_name(a.annotation)
                if t:
                    types[a.arg] = t
        for stmt in body:
            for n in ast.walk(stmt):
                if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
                    continue
                if isinstance(n, ast.Assign):
                    t = _constructor_type(n.value)
                    if t:
                        for tgt in n.targets:
                            if isinstance(tgt, ast.Name):
                                types[tgt.id] = t
                elif isinstance(n, ast.AnnAssign) and isinstance(n.target, ast.Name):
                    t = _annotation_name(n.annotation) or (_constructor_type(n.value) if n.value else None)
                    if t:
                        types[n.target.id] = t
                elif isinstance(n, (ast.With, ast.AsyncWith)):
                    for item in n.items:
                        t = _constructor_type(item.context_expr)
                        if t and isinstance(item.optional_vars, ast.Name):
                            types[item.optional_vars.id] = t
        return types

    def _mk_call(self, caller_id: str, name: str, line: int, dyn: bool, local_types: dict[str, str]) -> RawCall:
        head = name.split(".")[0]
        return RawCall(caller_id=caller_id, name=name, line=line, dynamic=dyn, receiver_type=local_types.get(head))

    def _decorator_names(self, decs: list[ast.expr]) -> list[str]:
        return [self._segment(d, 120) for d in decs]

    def _route_tags(self, decs: list[ast.expr]) -> list[str]:
        tags = []
        for d in decs:
            if isinstance(d, ast.Call) and isinstance(d.func, ast.Attribute) and d.func.attr in ROUTE_METHODS:
                path = None
                if d.args and isinstance(d.args[0], ast.Constant) and isinstance(d.args[0].value, str):
                    path = d.args[0].value
                method = d.func.attr.upper()
                if method in ("ROUTE", "API_ROUTE"):
                    for kw in d.keywords:
                        if kw.arg == "methods" and isinstance(kw.value, (ast.List, ast.Tuple)) and kw.value.elts:
                            el = kw.value.elts[0]
                            if isinstance(el, ast.Constant):
                                method = str(el.value).upper()
                    if method in ("ROUTE", "API_ROUTE"):
                        method = "GET"
                tags.append(f"route:{method} {path or '?'}")
        if tags:
            tags.append("entrypoint")
        return tags

    # ------------------------------------------------------------- visitors
    def _visit_class(self, node: ast.ClassDef, parent_id: str, qual_prefix: str):
        qual = f"{qual_prefix}{node.name}"
        cid = f"{self._mod}:{qual}"
        seg = self._lines[node.lineno - 1 : node.end_lineno]
        doc = ast.get_docstring(node)
        bases = [b for b in (dotted_name(x)[0] for x in node.bases) if b]
        tags = []
        if any(b.split(".")[-1] in ("Exception", "BaseException") or b.endswith("Error") for b in bases):
            tags.append("exception")
        if any(b.split(".")[-1] in ("BaseModel", "Model", "Base", "DeclarativeBase") for b in bases):
            tags.append("model")
        if any(self._segment(d).split("(")[0].endswith("dataclass") for d in node.decorator_list):
            tags.append("dataclass")
        cls_node = Node(
            id=cid,
            type="class",
            name=node.name,
            qualname=f"{self._mod}.{qual}",
            file=self._rel,
            start_line=node.lineno,
            end_line=node.end_lineno,
            parent=parent_id,
            docstring=doc[:400] if doc else None,
            decorators=self._decorator_names(node.decorator_list),
            bases=bases,
            tags=tags,
            metrics=Metrics(loc=len(seg), sloc=_sloc(seg)),
        )
        self._res.nodes.append(cls_node)

        attr_types: dict[str, str] = {}
        # class-level annotations: repo: OrderRepository
        for stmt in node.body:
            if isinstance(stmt, ast.AnnAssign) and isinstance(stmt.target, ast.Name):
                t = _annotation_name(stmt.annotation)
                if t:
                    attr_types[stmt.target.id] = t

        for stmt in node.body:
            if isinstance(stmt, (ast.FunctionDef, ast.AsyncFunctionDef)):
                self._visit_function(stmt, parent_id=cid, qual_prefix=f"{qual}.", class_id=cid)
                attr_types.update(self._self_attr_types(stmt))
            elif isinstance(stmt, ast.ClassDef):
                self._visit_class(stmt, parent_id=cid, qual_prefix=f"{qual}.")
            elif isinstance(stmt, (ast.Import, ast.ImportFrom)):
                self._record_import(stmt)
        if attr_types:
            self._res.class_attr_types[cid] = attr_types

    def _self_attr_types(self, fn: FuncDef) -> dict[str, str]:
        """self.repo = OrderRepository()  /  self.repo = repo (repo: OrderRepository)."""
        out: dict[str, str] = {}
        if not fn.args.args:
            return out
        self_name = fn.args.args[0].arg
        param_types = self._local_types([], fn.args)
        for n in ast.walk(fn):
            targets, value, ann = [], None, None
            if isinstance(n, ast.Assign):
                targets, value = n.targets, n.value
            elif isinstance(n, ast.AnnAssign):
                targets, value, ann = [n.target], n.value, n.annotation
            for tgt in targets:
                if isinstance(tgt, ast.Attribute) and isinstance(tgt.value, ast.Name) and tgt.value.id == self_name:
                    t = _annotation_name(ann) if ann is not None else None
                    if not t and value is not None:
                        t = _constructor_type(value)
                        if not t and isinstance(value, ast.Name):
                            t = param_types.get(value.id)
                    if t:
                        out[tgt.attr] = t
        return out

    def _visit_function(self, node: FuncDef, parent_id: str, qual_prefix: str, class_id: Optional[str]):
        qual = f"{qual_prefix}{node.name}"
        fid = f"{self._mod}:{qual}"
        is_method = class_id is not None and parent_id == class_id
        seg = self._lines[node.lineno - 1 : node.end_lineno]
        doc = ast.get_docstring(node)
        decs = self._decorator_names(node.decorator_list)
        tags: list[str] = []
        if isinstance(node, ast.AsyncFunctionDef):
            tags.append("async")
        for d in decs:
            short = d.split("(")[0].split(".")[-1]
            if short in ("property", "staticmethod", "classmethod", "abstractmethod", "cached_property"):
                tags.append(short)
        tags += self._route_tags(node.decorator_list)
        if node.name.startswith("test_"):
            tags.append("test")
        if node.name == "main" and not is_method:
            tags.append("entrypoint")
        if is_method and node.name.startswith("__") and node.name.endswith("__"):
            tags.append("dunder")

        try:
            sig = f"{'async ' if isinstance(node, ast.AsyncFunctionDef) else ''}def {node.name}({ast.unparse(node.args)})"
            if node.returns is not None:
                sig += f" -> {ast.unparse(node.returns)}"
        except Exception:
            sig = f"def {node.name}(...)"

        n_params = len(node.args.posonlyargs) + len(node.args.args) + len(node.args.kwonlyargs)
        n_params += 1 if node.args.vararg else 0
        n_params += 1 if node.args.kwarg else 0
        if is_method and "staticmethod" not in tags and n_params:
            n_params -= 1  # don't count self/cls

        branches = self._branches(node.body, depth=0)
        fn_node = Node(
            id=fid,
            type="method" if is_method else "function",
            name=node.name,
            qualname=f"{self._mod}.{qual}",
            file=self._rel,
            start_line=(node.decorator_list[0].lineno if node.decorator_list else node.lineno),
            end_line=node.end_lineno,
            parent=parent_id,
            signature=sig,
            docstring=doc[:400] if doc else None,
            decorators=decs,
            tags=tags,
            is_async=isinstance(node, ast.AsyncFunctionDef),
            branches=branches,
            metrics=Metrics(
                loc=len(seg),
                sloc=_sloc(seg),
                complexity=cyclomatic_complexity(node),
                num_params=n_params,
                num_branches=sum(1 for b in branches if b.type not in ("return", "raise")),
            ),
        )
        self._res.nodes.append(fn_node)

        local_types = self._local_types(node.body, node.args)
        for name, line, dyn in _calls_in(node.body):
            self._res.calls.append(self._mk_call(fid, name, line, dyn, local_types))

        # nested defs and imports inside the function
        for sub in ast.walk(node):
            if sub is node:
                continue
            if isinstance(sub, (ast.Import, ast.ImportFrom)):
                self._record_import(sub)
        for stmt in self._direct_nested_defs(node.body):
            if isinstance(stmt, ast.ClassDef):
                self._visit_class(stmt, parent_id=fid, qual_prefix=f"{qual}.")
            else:
                self._visit_function(stmt, parent_id=fid, qual_prefix=f"{qual}.", class_id=None)

    def _direct_nested_defs(self, body: list[ast.stmt]):
        """Function/class defs nested in this body (including inside if/for/try), not deeper defs."""
        stack = list(body)
        while stack:
            s = stack.pop(0)
            if isinstance(s, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
                yield s
                continue
            for field in ("body", "orelse", "finalbody", "handlers", "cases"):
                stack.extend(getattr(s, field, []) or [])

    # ------------------------------------------------------- control flow
    def _header_calls(self, stmt: ast.stmt) -> list[str]:
        """Calls in a compound statement's header only (test/iter/items)."""
        exprs = []
        for f in ("test", "iter", "subject"):
            v = getattr(stmt, f, None)
            if v is not None:
                exprs.append(v)
        for item in getattr(stmt, "items", []) or []:
            exprs.append(item.context_expr)
        return [c[0] for c in _calls_in(exprs)]

    def _block_calls(self, body: list[ast.stmt]) -> list[str]:
        """Calls made directly in a block (simple statements + headers of compound ones)."""
        out: list[str] = []
        for s in body:
            if isinstance(s, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
                continue
            if hasattr(s, "body") and isinstance(getattr(s, "body"), list):
                out += self._header_calls(s)
            else:
                out += [c[0] for c in _calls_in([s])]
        return out

    def _else_line(self, first_stmt_line: int, keyword: str, floor: int) -> int:
        """Find the line containing `else:` / `finally:` above the first statement of a block."""
        i = first_stmt_line - 1
        while i >= floor:
            text = self._lines[i - 1].strip() if 0 < i <= len(self._lines) else ""
            if text.startswith(keyword):
                return i
            i -= 1
        return first_stmt_line

    def _branches(self, body: list[ast.stmt], depth: int) -> list[Branch]:
        out: list[Branch] = []
        for s in body:
            if isinstance(s, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
                continue
            if isinstance(s, ast.If):
                out += self._if_chain(s, depth, is_elif=False)
            elif isinstance(s, (ast.For, ast.AsyncFor, ast.While)):
                kind = "while" if isinstance(s, ast.While) else "for"
                cond = self._segment(s.test) if kind == "while" else f"{self._segment(s.target)} in {self._segment(s.iter)}"
                out.append(Branch(type=kind, line=s.lineno, end_line=s.end_lineno, condition=cond, depth=depth,
                                  calls=self._header_calls(s) + self._block_calls(s.body)))
                out += self._branches(s.body, depth + 1)
                if s.orelse:
                    ln = self._else_line(s.orelse[0].lineno, "else", s.lineno)
                    out.append(Branch(type="else", line=ln, end_line=s.orelse[-1].end_lineno, depth=depth,
                                      calls=self._block_calls(s.orelse)))
                    out += self._branches(s.orelse, depth + 1)
            elif isinstance(s, (ast.Try, getattr(ast, "TryStar", ast.Try))):
                out.append(Branch(type="try", line=s.lineno, end_line=s.body[-1].end_lineno, depth=depth,
                                  calls=self._block_calls(s.body)))
                out += self._branches(s.body, depth + 1)
                for h in s.handlers:
                    cond = self._segment(h.type) if h.type is not None else "Exception"
                    out.append(Branch(type="except", line=h.lineno, end_line=h.end_lineno, condition=cond, depth=depth,
                                      calls=self._block_calls(h.body)))
                    out += self._branches(h.body, depth + 1)
                if s.orelse:
                    ln = self._else_line(s.orelse[0].lineno, "else", s.lineno)
                    out.append(Branch(type="else", line=ln, end_line=s.orelse[-1].end_lineno, depth=depth,
                                      calls=self._block_calls(s.orelse)))
                    out += self._branches(s.orelse, depth + 1)
                if s.finalbody:
                    ln = self._else_line(s.finalbody[0].lineno, "finally", s.lineno)
                    out.append(Branch(type="finally", line=ln, end_line=s.finalbody[-1].end_lineno, depth=depth,
                                      calls=self._block_calls(s.finalbody)))
                    out += self._branches(s.finalbody, depth + 1)
            elif isinstance(s, (ast.With, ast.AsyncWith)):
                cond = ", ".join(self._segment(i.context_expr) for i in s.items)
                out.append(Branch(type="with", line=s.lineno, end_line=s.end_lineno, condition=cond, depth=depth,
                                  calls=self._header_calls(s) + self._block_calls(s.body)))
                out += self._branches(s.body, depth + 1)
            elif hasattr(ast, "Match") and isinstance(s, ast.Match):
                out.append(Branch(type="match", line=s.lineno, end_line=s.end_lineno, condition=self._segment(s.subject),
                                  depth=depth, calls=self._header_calls(s)))
                for c in s.cases:
                    cond = self._segment(c.pattern) + (f" if {self._segment(c.guard)}" if c.guard else "")
                    end = c.body[-1].end_lineno if c.body else c.pattern.end_lineno
                    out.append(Branch(type="case", line=c.pattern.lineno, end_line=end, condition=cond, depth=depth + 1,
                                      calls=self._block_calls(c.body)))
                    out += self._branches(c.body, depth + 2)
            elif isinstance(s, ast.Return):
                out.append(Branch(type="return", line=s.lineno, end_line=s.end_lineno,
                                  condition=self._segment(s.value) if s.value is not None else None, depth=depth,
                                  calls=[c[0] for c in _calls_in([s])]))
            elif isinstance(s, ast.Raise):
                out.append(Branch(type="raise", line=s.lineno, end_line=s.end_lineno,
                                  condition=self._segment(s.exc) if s.exc is not None else None, depth=depth,
                                  calls=[c[0] for c in _calls_in([s])]))
        return out

    def _if_chain(self, s: ast.If, depth: int, is_elif: bool) -> list[Branch]:
        out = [Branch(type="elif" if is_elif else "if", line=s.lineno, end_line=s.body[-1].end_lineno,
                      condition=self._segment(s.test), depth=depth,
                      calls=self._header_calls(s) + self._block_calls(s.body))]
        out += self._branches(s.body, depth + 1)
        if s.orelse:
            first = s.orelse[0]
            line_text = self._lines[first.lineno - 1].lstrip() if first.lineno <= len(self._lines) else ""
            if len(s.orelse) == 1 and isinstance(first, ast.If) and line_text.startswith("elif"):
                out += self._if_chain(first, depth, is_elif=True)
            else:
                ln = self._else_line(first.lineno, "else", s.lineno)
                out.append(Branch(type="else", line=ln, end_line=s.orelse[-1].end_lineno, depth=depth,
                                  calls=self._block_calls(s.orelse)))
                out += self._branches(s.orelse, depth + 1)
        return out
