import { isCallable } from "../src/utils/symbols";
import { it, expect, vi } from "vitest";
import JSZip from "jszip";
import {
  mergeBackendOrLocalGraph,
  parseProject,
} from "../src/utils/codeParser";
import {
  parseRepoUrl,
  selectTree,
  ingestGitHubRepo,
} from "../src/utils/githubIngest";
import { sampleProjects } from "../src/data/sampleGraph";
import { analyzeImpact } from "../src/utils/impactAnalyzer";
import { generateReplay } from "../src/utils/replayEngine";
const sources = {
  "src/main.py": "from helper import save\ndef main():\n    return save()",
  "src/helper.py": 'def save():\n    return db.execute("SELECT 1")',
};
it("resolves ZIP and folder call targets with backend unavailable", async () => {
  const zip = new JSZip();
  Object.entries(sources).forEach(([f, s]) => zip.file(f, s));
  zip.file("node_modules/no.js", "bad code");
  const folder = Object.entries(sources).map(([p, s]) =>
    Object.assign(new File([s], p.split("/").pop()), { webkitRelativePath: p }),
  );
  for (const input of [
    new File([await zip.generateAsync({ type: "uint8array" })], "repo.zip"),
    folder,
  ]) {
    const g = await mergeBackendOrLocalGraph(input);
    expect(Object.keys(g.files)).toHaveLength(2);
    expect(g.edges.find((e) => e.callee === "save")?.target).toBe(
      g.nodes.find((n) => n.label === "save").id,
    );
    expect(g.nodes.some((n) => n.nodeType === "database")).toBe(true);
  }
});
it("parses GitHub URLs, filters trees and loads immutable raw contents", async () => {
  expect(
    parseRepoUrl("https://github.com/org/repo/tree/feature/sample").ref,
  ).toBe("feature/sample");
  expect(() => parseRepoUrl("https://example.org/org/repo")).toThrow();
  expect(
    selectTree([
      { type: "blob", path: "src/a.py", size: 24 },
      { type: "blob", path: "node_modules/a.js", size: 10 },
    ]),
  ).toHaveLength(1);
  const fetcher = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({sha:"revision", commit:{tree:{sha:"abc"}}}))
    .mockResolvedValueOnce(
      Response.json({
        sha: "abc",
        tree: [{ type: "blob", path: "src/a.py", size: 24 }],
      }),
    )
    .mockResolvedValueOnce(new Response("def run():\n    pass"));
  try {
    expect(
      (await ingestGitHubRepo("org/repo", null, () => {})).nodes.find(isCallable).label,
    ).toBe("run");
    expect(fetcher.mock.calls[0][0]).toContain("/commits/HEAD");
    expect(fetcher.mock.calls[1][0]).toContain("/git/trees/abc?recursive=1");
    expect(fetcher.mock.calls[2][0]).toContain("/revision/src/a.py");
  } finally {
    fetcher.mockRestore();
  }
});
it("parses Java class, method and call locations", () => {
  const g = parseProject("java", {
    "Main.java": "class Main {\n void run(){ save(); }\n void save(){}\n}",
  });
  expect(g.nodes.map((n) => n.label)).toEqual(["Main", "run", "save"]);
  expect(g.edges[0]).toMatchObject({
    target: g.nodes[2].id,
    line: 2,
    uncertain: false,
  });
});
it("maps COBOL IO, JS APIs and recursive callers", () => {
  const ledger = sampleProjects["legacy-ledger"],
    load = ledger.nodes.find((n) => n.label === "LOAD-ENTRY");
  expect(load.kind).toBe("procedure");
  expect(ledger.nodes.some((n) => n.nodeType === "database")).toBe(true);
  expect(analyzeImpact(ledger, load.id).upstream).toContain(
    ledger.nodes.find((n) => n.label === "RUN-BATCH").id,
  );
  const js = sampleProjects["payment-service"];
  expect(js.nodes.some((n) => n.nodeType === "api")).toBe(true);
  expect(js.edges.find((e) => e.callee === "charge").uncertain).toBe(false);
});
it("changes replay traversal on branch selection", () => {
  const g = sampleProjects["e-commerce-api"],
    entry = g.nodes.find((n) => n.label === "checkout"),
    trace = generateReplay(g, entry.id);
  expect(trace.some((s) => s.label === "charge_card")).toBe(true);
  const alt = generateReplay(g, entry.id, {
    [trace.find((s) => s.branch).branch]: false,
  });
  expect(alt.some((s) => s.label === "charge_card")).toBe(false);
  expect(alt.at(-1).diff.expression).toBe("False");
});
it("retains repository-root namespaces and maps HTTP routes to handlers", () => {
  const g = parseProject("service", {
    "routes.py":
      'import services.billing as billing\n@app.post("/checkout")\ndef submit():\n    return billing.charge()',
    "services/billing.py": "def charge():\n    pass",
  });
  expect(g.edges.find((e) => e.callee === "billing.charge").uncertain).toBe(
    false,
  );
  expect(g.nodes.find((n) => n.label === "POST /checkout")).toMatchObject({
    nodeType: "api",
    start_line: 2,
  });
});
it("falls back from failed backend to local ZIP parsing", async () => {
  const zip = new JSZip();
  zip.file("service.py", sources["src/helper.py"]);
  const file = new File(
    [await zip.generateAsync({ type: "uint8array" })],
    "repo.zip",
  );
  const request = vi
    .spyOn(globalThis, "fetch")
    .mockRejectedValue(new Error("offline"));
  try {
    expect(
      (await mergeBackendOrLocalGraph(file, "http://offline")).nodes.find(isCallable).label,
    ).toBe("save");
  } finally {
    request.mockRestore();
  }
});

import { selectTour } from "../src/utils/selectTour";
it("uses callable entries, distinct resolved callers and the highest severity finding", () => {
  const nodes=["worker","submit","save"].map((id,i)=>({id,label:id,file:"app.py",kind:"method",start_line:i+1,end_line:i+1}));
  const edges=[{source:"submit",target:"save"},{source:"worker",target:"save"},{source:"save",target:"worker",uncertain:true}];
  const issues=[{file:"app.py",line:1,type:"Warning"},{file:"app.py",line:2,type:"Error"}];
  const tour=selectTour({nodes,edges},issues);
  expect(tour.entry.id).toBe("submit");
  expect(tour.impact.id).toBe("save");
  expect(tour.finding).toBe(issues[1]);
  expect(tour.risk.id).toBe("submit");
  expect(selectTour({nodes:[],edges:[]},[]).entry).toBeUndefined();
  expect(selectTour({nodes,edges},[]).finding).toBeUndefined();
});
