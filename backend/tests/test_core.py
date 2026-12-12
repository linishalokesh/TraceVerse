import io
import zipfile
from pathlib import Path

from fastapi.testclient import TestClient

from app.ingestion import analyze
from app.main import app

SAMPLE = Path(__file__).resolve().parent.parent / "sample_repo"
client = TestClient(app)


def _graph():
    g, _ = analyze(SAMPLE, "test", "sample", "path:sample")
    return g


def _edge(g, src, dst, etype="calls"):
    return next((e for e in g.edges if e.source == src and e.target == dst and e.type == etype), None)


def test_symbols_and_line_ranges():
    g = _graph()
    ids = {n.id: n for n in g.nodes}
    place = ids["shop.services.orders:OrderService.place"]
    assert place.type == "method" and place.file == "shop/services/orders.py"
    assert (place.start_line, place.end_line) == (17, 29)
    assert place.metrics.complexity == 3
    assert "route:POST /orders" in ids["shop.api:create_order"].tags


def test_call_resolution():
    g = _graph()
    # route -> module-level instance -> method
    assert _edge(g, "shop.api:create_order", "shop.services.orders:OrderService.place")
    # self.repo.save via typed __init__ param
    e = _edge(g, "shop.services.orders:OrderService.place", "shop.db.repo:OrderRepository.save")
    assert e and not e.uncertain and e.reason == "self-method"
    # relative `from . import pricing`
    assert _edge(g, "shop.services.orders:OrderService.place", "shop.services.pricing:compute_total")
    # inherited method
    assert _edge(g, "shop.services.orders:OrderService.place", "shop.services.orders:BaseService.log")
    assert _edge(g, "shop.services.orders:OrderService", "shop.services.orders:BaseService", "inherits")


def test_dynamic_calls_are_flagged():
    g = _graph()
    e = _edge(g, "shop.api:pay", "shop.services.payments:pay_card")
    assert e and e.uncertain and e.reason == "dynamic-getattr"


def test_branches():
    g = _graph()
    place = next(n for n in g.nodes if n.id == "shop.services.orders:OrderService.place")
    kinds = [b.type for b in place.branches]
    assert kinds[:3] == ["if", "elif", "else"]
    assert place.branches[0].condition == "total > 1000"


def test_api_zip_roundtrip():
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        for p in SAMPLE.rglob("*.py"):
            z.write(p, "sample-main/" + p.relative_to(SAMPLE).as_posix())
        z.writestr("../evil.py", "x = 1")  # zip-slip attempt must be ignored
    r = client.post("/api/repos/upload", files={"file": ("sample.zip", buf.getvalue(), "application/zip")})
    assert r.status_code == 200, r.text
    rid = r.json()["repo_id"]
    g = client.get(f"/api/repos/{rid}/graph").json()
    assert any(n["id"] == "shop.api:create_order" for n in g["nodes"])
    assert client.get(f"/api/repos/{rid}/graph?level=module").status_code == 200
    loc = client.get(f"/api/repos/{rid}/locate", params={"path": "shop/services/orders.py", "line": 21}).json()
    assert loc["node"]["id"] == "shop.services.orders:OrderService.place" and loc["branch"]["type"] == "if"
    assert client.get(f"/api/repos/{rid}/file", params={"path": "../../etc/passwd"}).status_code == 404
    client.delete(f"/api/repos/{rid}")
