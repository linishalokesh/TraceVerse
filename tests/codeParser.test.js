import { it, expect } from "vitest";
import { parseSourceToGraph } from "../src/utils/codeParser";
it("resolves direct calls and retains uncertain calls at exact locations", () => {
  const g = parseSourceToGraph(
    "a.py",
    "def save():\n    pass\ndef run():\n    save()\n    getattr(obj, key)()",
  );
  const symbols = g.nodes.filter(n=>n.kind!=="module");
  expect(g.nodes.filter(n=>n.kind==="module").map(n=>n.label)).toEqual(["a.py"]);
  expect(symbols.map((n) => [n.label, n.start_line, n.end_line])).toEqual([
    ["save", 1, 2],
    ["run", 3, 5],
  ]);
  expect(g.edges).toContainEqual(
    expect.objectContaining({
      source: symbols[1].id,
      target: symbols[0].id,
      line: 4,
    }),
  );
  expect(g.edges.some((e) => e.uncertain)).toBe(true);
  expect(parseSourceToGraph("empty.py", "").nodes).toEqual([
    expect.objectContaining({kind:"module", file:"empty.py"}),
  ]);
});
it("keeps shadowed parameters unresolved", () => {
  const g = parseSourceToGraph(
    "a.py",
    "def save():\n    pass\ndef run(save):\n    save()",
  );
  expect(g.edges[0].uncertain).toBe(true);
});

it("routes archive uploads to the configured backend", async () => {
  const { mergeBackendOrLocalGraph } = await import("../src/utils/codeParser");
  const archive = new File(["archive"], "repo.zip");

  const graph = {
    project: { name: "archive" },
    files: {},
    nodes: [],
    edges: [],
  };
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async (url, opts) => {
      expect(url).toBe("http://backend/api/analyze");
      expect(opts.body.get("file").name).toBe("repo.zip");
      return { ok: true, json: async () => graph };
    };
    expect(await mergeBackendOrLocalGraph(archive, "http://backend")).toEqual(
      graph,
    );
  } finally {
    globalThis.fetch = original;
  }
});
