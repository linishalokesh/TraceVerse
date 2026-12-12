"""
Repository ingestion: ZIP upload, Git URL clone, (dev) local path.
Scans the folder, detects languages, runs adapters, returns a Graph.
"""
from __future__ import annotations

import os
import re
import shutil
import stat
import subprocess
import uuid
import zipfile
from pathlib import Path, PurePosixPath
from typing import Optional

from app.adapters import ADAPTERS, EXTENSION_LANGUAGE
from app.graph_builder import GraphBuilder
from app.schema import FileInfo

DATA_DIR = Path(os.environ.get("TRACEVERSE_DATA", Path(__file__).resolve().parent.parent / "data"))
MAX_ZIP_BYTES = int(os.environ.get("TRACEVERSE_MAX_ZIP_MB", "200")) * 1024 * 1024
MAX_UNPACKED_BYTES = int(os.environ.get("TRACEVERSE_MAX_UNPACKED_MB", "500")) * 1024 * 1024
MAX_FILES = int(os.environ.get("TRACEVERSE_MAX_FILES", "20000"))
MAX_PARSE_BYTES = 1_000_000          # skip parsing single files bigger than 1 MB (generated code)
GIT_TIMEOUT = int(os.environ.get("TRACEVERSE_GIT_TIMEOUT", "180"))

SKIP_DIRS = {
    ".git", ".hg", ".svn", "node_modules", "__pycache__", ".venv", "venv", "env", ".env", ".tox", ".nox",
    "site-packages", "dist", "build", ".mypy_cache", ".pytest_cache", ".ruff_cache", ".idea", ".vscode",
    ".eggs", "htmlcov", ".next", "coverage", "__MACOSX",
}

GIT_URL_RE = re.compile(r"^(https://|git@)[\w.\-]+(:\d+)?[/:][\w.\-~/]+?(\.git)?/?$")


class IngestError(Exception):
    pass


def new_repo_dir() -> tuple[str, Path]:
    repo_id = uuid.uuid4().hex[:12]
    d = DATA_DIR / "repos" / repo_id
    (d / "src").mkdir(parents=True, exist_ok=True)
    return repo_id, d


# --------------------------------------------------------------------- ZIP
def extract_zip(zip_path: Path, dest: Path) -> Path:
    if zip_path.stat().st_size > MAX_ZIP_BYTES:
        raise IngestError(f"ZIP too large (> {MAX_ZIP_BYTES // 1024 // 1024} MB)")
    try:
        zf = zipfile.ZipFile(zip_path)
    except zipfile.BadZipFile:
        raise IngestError("Uploaded file is not a valid ZIP archive")
    dest_resolved = dest.resolve()
    total = 0
    count = 0
    with zf:
        for info in zf.infolist():
            name = info.filename.replace("\\", "/")
            if not name or name.endswith("/"):
                continue
            parts = PurePosixPath(name).parts
            if name.startswith("/") or ".." in parts or (parts and ":" in parts[0]):
                continue  # zip-slip protection
            if any(p in SKIP_DIRS for p in parts[:-1]):
                continue
            # skip symlinks stored in the zip
            if (info.external_attr >> 16) & 0o170000 == stat.S_IFLNK:
                continue
            total += info.file_size
            count += 1
            if total > MAX_UNPACKED_BYTES:
                raise IngestError("ZIP expands beyond the size limit")
            if count > MAX_FILES * 3:
                raise IngestError("ZIP contains too many files")
            target = (dest / name).resolve()
            if not str(target).startswith(str(dest_resolved) + os.sep):
                continue
            target.parent.mkdir(parents=True, exist_ok=True)
            with zf.open(info) as src, open(target, "wb") as out:
                shutil.copyfileobj(src, out)
    return _unwrap_single_folder(dest)


def _unwrap_single_folder(root: Path) -> Path:
    """repo.zip often contains one top folder (repo-main/). Use it as the root."""
    entries = [e for e in root.iterdir() if e.name not in SKIP_DIRS and not e.name.startswith(".")]
    if len(entries) == 1 and entries[0].is_dir():
        return entries[0]
    return root


# --------------------------------------------------------------------- GIT
def clone_git(url: str, dest: Path, branch: Optional[str] = None) -> Path:
    url = url.strip()
    if not GIT_URL_RE.match(url):
        raise IngestError("Only https:// or git@ repository URLs are supported")
    if url.startswith("https://github.com/") and url.count("/") > 4 and "/tree/" in url:
        # https://github.com/user/repo/tree/branch -> clone repo, use branch
        base, _, br = url.partition("/tree/")
        url, branch = base, branch or br.split("/")[0]
    cmd = ["git", "clone", "--depth", "1", "--single-branch", "--no-tags"]
    if branch:
        if not re.match(r"^[\w.\-/]+$", branch):
            raise IngestError("Invalid branch name")
        cmd += ["--branch", branch]
    cmd += ["--", url, str(dest)]
    env = dict(os.environ, GIT_TERMINAL_PROMPT="0", GIT_LFS_SKIP_SMUDGE="1")
    try:
        p = subprocess.run(cmd, capture_output=True, text=True, timeout=GIT_TIMEOUT, env=env)
    except subprocess.TimeoutExpired:
        raise IngestError(f"git clone timed out after {GIT_TIMEOUT}s")
    if p.returncode != 0:
        msg = (p.stderr or p.stdout).strip().splitlines()
        raise IngestError("git clone failed: " + (msg[-1] if msg else "unknown error"))
    shutil.rmtree(dest / ".git", ignore_errors=True)
    return dest


# --------------------------------------------------------------------- SCAN
def iter_source_files(root: Path):
    count = 0
    for dirpath, dirnames, filenames in os.walk(root, followlinks=False):
        dirnames[:] = sorted(d for d in dirnames if d not in SKIP_DIRS and not d.startswith(".") and not d.endswith(".egg-info"))
        for fn in sorted(filenames):
            ext = os.path.splitext(fn)[1].lower()
            lang = EXTENSION_LANGUAGE.get(ext)
            if not lang:
                continue
            full = Path(dirpath) / fn
            if full.is_symlink():
                continue
            count += 1
            if count > MAX_FILES:
                return
            yield full, full.relative_to(root).as_posix(), lang


def read_text(path: Path) -> str:
    data = path.read_bytes()
    for enc in ("utf-8", "utf-8-sig", "latin-1"):
        try:
            return data.decode(enc)
        except UnicodeDecodeError:
            continue
    return data.decode("utf-8", errors="replace")


def analyze(root: Path, repo_id: str, repo_name: str, source: str):
    """Run all adapters over the folder and build the graph. Returns (Graph, nx.DiGraph)."""
    builder = GraphBuilder(repo_id, repo_name, source)
    for full, rel, lang in iter_source_files(root):
        size = full.stat().st_size
        adapter = ADAPTERS.get(lang)
        if size > MAX_PARSE_BYTES:
            builder.add_file(FileInfo(path=rel, language=lang, loc=0, parsed=False, error="file too large, skipped"))
            continue
        text = read_text(full)
        loc = text.count("\n") + (1 if text and not text.endswith("\n") else 0)
        if adapter is None:
            builder.add_file(FileInfo(path=rel, language=lang, loc=loc, parsed=False, error="no adapter yet"))
            continue
        module_name = adapter.module_name_for(rel)
        result = adapter.parse_file(rel, text, module_name)
        builder.add_result(result)
        builder.add_file(FileInfo(path=rel, language=lang, loc=loc, parsed=result.error is None, error=result.error))
    if not builder.files:
        raise IngestError("No supported source files found in repository")
    return builder.build()


def build_file_tree(files) -> dict:
    """Nested folder tree for the dashboard sidebar."""
    root: dict = {"name": "", "path": "", "type": "dir", "children": {}}
    for f in files:
        parts = f.path.split("/")
        cur = root
        for i, p in enumerate(parts[:-1]):
            cur = cur["children"].setdefault(p, {"name": p, "path": "/".join(parts[: i + 1]), "type": "dir", "children": {}})
        cur["children"][parts[-1]] = {"name": parts[-1], "path": f.path, "type": "file", "language": f.language,
                                      "loc": f.loc, "parsed": f.parsed, "error": f.error}

    def finalize(node):
        if node["type"] == "dir":
            kids = [finalize(c) for c in node["children"].values()]
            kids.sort(key=lambda c: (c["type"] != "dir", c["name"].lower()))
            node["children"] = kids
        return node

    return finalize(root)
