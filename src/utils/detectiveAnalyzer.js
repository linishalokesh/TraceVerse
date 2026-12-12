import { maskLiterals, parseSourceToGraph } from "./codeParser";
const rules = [
  [
    /\/\s*0(?:\.0+)?(?![\w.])/,
    "Division by zero",
    "Check the denominator before dividing.",
  ],
  [
    /^\s*except\s*:/,
    "Bare exception handler",
    "Catch the expected exception type.",
  ],
  [
    /\bcatch\s*(?:\([^)]*\))?\s*\{\s*\}/,
    "Empty catch block",
    "Handle the error or propagate it.",
  ],
  [
    /\b(?:eval|exec)\s*\(/,
    "Dynamic execution",
    "Replace dynamic code with explicit operations.",
  ],
  [
    /\bexecute\s*\(.*(?:\+|f["'])/,
    "SQL string construction",
    "Pass parameters separately.",
  ],
];
export function analyzeCodeIssues(file, code, graph) {
  if (typeof code !== "string") return [];
  const issues = [],
    lines = code.split(/\r?\n/);
  function add(title, line, fix) {
    issues.push({
      id: file + ":" + line + ":" + title,
      file,
      line,
      type: title === "Division by zero" ? "Error" : "Warning",
      title,
      description: title,
      fix,
      code: lines[line - 1],
    });
  }
  maskLiterals(file, code)
    .split(/\r?\n/)
    .forEach((line, i) => {
      if (/^\s*(#|\/\/)/.test(line)) return;
      for (const [pattern, title, fix] of rules)
        if (pattern.test(line)) add(title, i + 1, fix);
      const name = line.match(
        /^\s*(?:(?:const|let|var)\s+)?([a-zA-Z_]\w*)\s*=(?!=)/,
      )?.[1];
      if (
        name &&
        !name.startsWith("_") &&
        code.match(new RegExp("\\b" + name + "\\b", "g"))?.length === 1
      )
        add(
          "Unused variable " + name,
          i + 1,
          "Check whether the assignment is needed.",
        );
    });
  if (graph?.files[file] !== code) {
    try {
      graph = parseSourceToGraph(file, code);
    } catch (error) {
      add(
        "Syntax error",
        Number(error.message.match(/\d+/)?.[0]) || 1,
        "Check the syntax at this location.",
      );
      return issues;
    }
  }
  const edges = graph.edges.filter((e) => e.target && !e.uncertain);
  for (const n of graph.nodes.filter((n) => n.file === file)) {
    if (n.metrics?.complexity >= 8 || n.metrics?.loc > 50)
      add("Complexity hotspot", n.start_line, "Extract a smaller helper.");
    const seen = new Set(),
      pending = edges
        .filter((e) => e.source === n.id && e.target !== n.id)
        .map((e) => e.target);
    while (pending.length) {
      const id = pending.pop();
      if (id === n.id) {
        add("Circular dependency", n.start_line, "Inspect the call cycle.");
        break;
      }
      if (!seen.has(id)) {
        seen.add(id);
        pending.push(
          ...edges.filter((e) => e.source === id).map((e) => e.target),
        );
      }
    }
  }
  return issues;
}
export function generateDetectiveChallenges(g) {
  const result = [];
  function quiz(kind, n, question, answer, choices, explanation) {
    const options = [...new Set([answer, ...choices])].slice(0, 4).sort();
    if (options.length > 1)
      result.push({
        id: kind + n.id + question,
        kind,
        question,
        options,
        answerIndex: options.indexOf(answer),
        hint: "Inspect " + n.file + " near line " + n.start_line,
        explanation,
        targetFile: n.file,
        targetLine: n.start_line,
      });
  }
  for (const e of g.edges.filter((e) => e.target && !e.uncertain)) {
    const a = g.nodes.find((n) => n.id === e.source),
      b = g.nodes.find((n) => n.id === e.target);
    if (a && b)
      quiz(
        "trace",
        a,
        "Which function does " + a.label + " call at line " + e.line + "?",
        b.label,
        g.nodes.map((n) => n.label),
        a.label + " calls " + b.label + " at " + a.file + ":" + e.line,
      );
  }
  for (const [file, source] of Object.entries(g.files)) {
    for (const issue of analyzeCodeIssues(file, source, g))
      quiz(
        "bug",
        { id: file, file, start_line: issue.line },
        "What deserves attention at " + file + ":" + issue.line + "?",
        issue.title,
        ["Missing import", "Unreachable branch"],
        issue.fix,
      );
  }
  for (const n of g.nodes)
    quiz(
      "complexity",
      n,
      "What is the measured complexity of " + n.label + "?",
      String(n.metrics?.complexity || 1),
      ["1", "2", "3", "4"],
      "The syntax tree gives a complexity of " +
        (n.metrics?.complexity || 1) +
        ".",
    );
  return result;
}
