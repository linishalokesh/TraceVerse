"""
LanguageAdapter contract.

An adapter turns ONE source file into raw symbols + raw (unresolved) calls/imports.
The GraphBuilder then resolves names across the whole repo and emits Graph JSON.

To add Java / JS / COBOL later: subclass LanguageAdapter, implement parse_file(),
and register it in adapters/__init__.py. Nothing else changes.
"""
from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Optional

from app.schema import Node


@dataclass
class RawCall:
    caller_id: str            # node id of the function/method/module making the call
    name: str                 # dotted call text as written, e.g. "self.repo.save", "helpers.fmt", "Order"
    line: int
    dynamic: bool = False     # getattr(), eval(), callable variables, etc.
    receiver_type: Optional[str] = None  # inferred raw type of the first name part, e.g. svc = OrderService()


@dataclass
class RawImport:
    module_id: str            # node id of the importing module
    target: str               # absolute dotted module, e.g. "shop.db.repo"
    name: Optional[str]       # imported name for `from x import name` (None for `import x`)
    alias: str                # local binding name
    line: int
    level: int = 0            # relative import level (0 = absolute)


@dataclass
class ParseResult:
    nodes: list[Node] = field(default_factory=list)
    calls: list[RawCall] = field(default_factory=list)
    imports: list[RawImport] = field(default_factory=list)
    # class node id -> {attribute name -> raw type name}, e.g. {"m:OrderService": {"repo": "OrderRepository"}}
    class_attr_types: dict[str, dict[str, str]] = field(default_factory=dict)
    error: Optional[str] = None


class LanguageAdapter(ABC):
    language: str = "unknown"
    extensions: tuple[str, ...] = ()

    @abstractmethod
    def parse_file(self, rel_path: str, source: str, module_name: str) -> ParseResult:
        """Parse a single file. rel_path is posix relative path, module_name is dotted."""
        raise NotImplementedError

    def module_name_for(self, rel_path: str) -> str:
        """Default: path/to/file.ext -> path.to.file"""
        stem = rel_path.rsplit(".", 1)[0]
        return stem.replace("/", ".")
