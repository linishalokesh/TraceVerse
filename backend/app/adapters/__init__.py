from app.adapters.base import LanguageAdapter, ParseResult, RawCall, RawImport
from app.adapters.python_adapter import PythonAdapter

# Registry: language name -> adapter instance.
# Add JavaAdapter / JSAdapter / CobolAdapter here when ready.
ADAPTERS: dict[str, LanguageAdapter] = {
    "python": PythonAdapter(),
}

# Extension -> language, used for detection even when no adapter exists yet.
EXTENSION_LANGUAGE = {
    ".py": "python",
    ".java": "java",
    ".js": "javascript", ".jsx": "javascript", ".mjs": "javascript",
    ".ts": "typescript", ".tsx": "typescript",
    ".cob": "cobol", ".cbl": "cobol", ".cpy": "cobol",
    ".f": "fortran", ".f90": "fortran", ".f95": "fortran", ".for": "fortran",
    ".go": "go", ".rb": "ruby", ".rs": "rust", ".c": "c", ".h": "c",
    ".cpp": "cpp", ".hpp": "cpp", ".cs": "csharp", ".php": "php", ".kt": "kotlin",
}

__all__ = ["ADAPTERS", "EXTENSION_LANGUAGE", "LanguageAdapter", "ParseResult", "RawCall", "RawImport"]
