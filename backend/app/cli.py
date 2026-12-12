"""Dump Graph JSON for a local folder without running the server.

    python -m app.cli path/to/repo graph.json
"""
import sys
from pathlib import Path

from app.ingestion import analyze


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    root = Path(sys.argv[1]).resolve()
    out = Path(sys.argv[2]) if len(sys.argv) > 2 else Path("graph.json")
    graph, _ = analyze(root, "local", root.name, f"path:{root}")
    out.write_text(graph.model_dump_json(indent=2))
    print(f"wrote {out}  ->  {graph.stats.model_dump()}")


if __name__ == "__main__":
    main()
