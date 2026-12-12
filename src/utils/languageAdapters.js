import { parser as java } from "@lezer/java";
export function parseJava(file, content) {
  const nodes = [],
    edges = [],
    line = (p) => content.slice(0, p).split("\n").length;
  function walk(n, owner) {
    if (
      [
        "ClassDeclaration",
        "MethodDeclaration",
        "ConstructorDeclaration",
      ].includes(n.name)
    ) {
      const name = n.getChild("Definition") || n.getChild("Identifier");
      const label = name
        ? content.slice(name.from, name.to)
        : content.slice(n.from, n.to).match(/(?:class\s+|\b)(\w+)\s*[({]/)?.[1];
      if (label) {
        owner = {
          id: file + ":" + n.from,
          label,
          file,
          kind: n.name === "ClassDeclaration" ? "class" : "function",
          start_line: line(n.from),
          end_line: line(n.to),
          metrics: { loc: line(n.to) - line(n.from) + 1, complexity: 1 },
        };
        nodes.push(owner);
      }
    }
    if (owner && n.name === "MethodInvocation") {
      const args = n.getChild("ArgumentList");
      const callee = content
        .slice(n.from, args?.from ?? n.to)
        .split("(")[0]
        .trim();
      edges.push({
        source: owner.id,
        callee,
        line: line(n.from),
        kind: "call",
        uncertain: true,
      });
    }
    if (owner && /^(If|For|While|Catch)/.test(n.name))
      owner.metrics.complexity++;
    for (let c = n.firstChild; c; c = c.nextSibling) walk(c, owner);
  }
  walk(java.parse(content).topNode, null);
  return { nodes, edges };
}
export function parseLegacy(file, source, language) {
  const nodes = [],
    edges = [],
    lines = source.split(/\r?\n/);
  let owner,
    procedure = false;
  function start(label, i, kind = "procedure") {
    if (owner) {
      owner.end_line = i;
      owner.metrics.loc = i - owner.start_line + 1;
    }
    owner = {
      id: file + ":" + (i + 1),
      label,
      file,
      kind,
      start_line: i + 1,
      end_line: lines.length,
      metrics: { loc: lines.length - i, complexity: 1 },
    };
    nodes.push(owner);
  }
  lines.forEach((raw, i) => {
    const s = raw.replace(/^\d{6}/, "").trim();
    if (!s || s.startsWith("*") || s.startsWith("!")) return;
    if (language === "COBOL") {
      if (/^PROCEDURE DIVISION/i.test(s)) {
        procedure = true;
        start("PROCEDURE DIVISION", i);
        return;
      }
      if (!procedure) return;
      const paragraph = s.match(/^([\w-]+)(?:\s+SECTION)?\.$/i);
      if (paragraph && !/^(EXIT|GOBACK|CONTINUE|END-|STOP)/i.test(s)) {
        start(paragraph[1], i);
        return;
      }
    } else if (language === "Fortran") {
      const m = s.match(/^(?:program|subroutine|function)\s+(\w+)/i);
      if (m) start(m[1], i);
    } else if (!owner) start(file, i, "module");
    if (!owner) return;
    if (/\b(IF|EVALUATE|WHEN)\b/i.test(s)) owner.metrics.complexity++;
    const m = s.match(
      /\b(PERFORM|CALL|READ|WRITE|SELECT|INSERT|UPDATE|DELETE)\s+['"]?([\w-]+)/i,
    );
    if (m)
      edges.push({
        source: owner.id,
        callee: m[2],
        operation: m[1].toUpperCase(),
        line: i + 1,
        kind: "call",
        uncertain: true,
      });
  });
  return { nodes, edges };
}
