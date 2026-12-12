import { it, expect } from "vitest";
import { sampleGraph as g } from "../src/data/sampleGraph";
import {
  generateArchitectureSvg,
  generateInteractiveHtml,
  generateReportContent,
} from "../src/utils/exportEngine";
it("escapes labels and includes every symbol", () => {
  const svg = generateArchitectureSvg({
    ...g,
    nodes: [...g.nodes, { ...g.nodes[0], label: "<script>&" }],
  });
  expect(svg).toContain("&lt;script&gt;&amp;");
  for (const n of g.nodes) expect(svg).toContain(n.label);
});
it("protects embedded script boundaries", () =>
  expect(
    generateInteractiveHtml({ ...g, files: { a: "</script><img>" } }),
  ).not.toContain("</script><img>"));
it.each(["MD", "TXT"])("exports real counts for %s", (format) => {
  const lines = generateReportContent({graphData:g, issues:[], format}).split("\n");
  expect(lines.slice(1,6)).toEqual(["Files: 4","Functions: 5","Edges: 7","","Complexity"]);
  expect(lines.slice(6, -2)).toEqual(g.nodes.map(n=>
    "- "+n.label+" · "+(n.metrics?.complexity??null)+" ("+n.file+":"+n.start_line+")"
  ));
});

it("routes same-file calls around the right edge", () => {
  const nodes = g.nodes.slice(0, 2).map((n) => ({ ...n, file: "one.py" }));
  const svg = generateArchitectureSvg({
    ...g,
    nodes,
    edges: [{ source: nodes[0].id, target: nodes[1].id }],
  });
  expect(svg).toContain("M195 86 C230 86 230 171 195 171");
});

it("exports structured JSON metrics", () => {
  const report = JSON.parse(generateReportContent({graphData:g, issues:[], format:"JSON"}));
  expect(report.project).toBe(g.project.name);
  expect(report.files).toBe(Object.keys(g.files).length);
  expect(report.functions).toBe(g.nodes.filter(n=>n.kind==="function").length);
  expect(report.complexity).toHaveLength(g.nodes.length);
  expect(report.resolvedEdges + report.unresolvedEdges).toBe(g.edges.length);
});
