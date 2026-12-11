export function generateReplay(g, entry, choices = {}) {
  const steps = [],
    nodes = new Map(g.nodes.map((n) => [n.id, n]));
  function add(n, line, event, diff = {}, extra = {}) {
    steps.push({
      node: n.id,
      label: n.label,
      file: n.file,
      line,
      event,
      diff,
      ...extra,
    });
  }
  function visit(n, path, inputs = []) {
    if (!n || steps.length >= 400 || path.includes(n.id)) return;
    const signature = g.files[n.file].split("\n")[n.start_line - 1] || "",
      parameters = (signature.match(/\(([^)]*)\)/)?.[1] || "")
        .split(",")
        .map((p) => p.trim().split(/[:= ]/)[0])
        .filter(Boolean);
    const frame = Object.fromEntries(
      parameters.map((p, i) => [p, inputs[i] || "<input " + p + ">"]),
    );
    const callPath = [...path, n.id].map((id) => nodes.get(id)?.label);
    function record(line, event, diff, extra = {}) {
      add(n, line, event, diff, { callPath, state: { ...frame }, ...extra });
    }
    record(n.start_line, "Enter", { inputs: { ...frame } });
    const lines = g.files[n.file].split("\n"),
      calls = g.edges.filter((e) => e.source === n.id),
      stack = [];
    for (
      let line = n.start_line;
      line <= n.end_line && steps.length < 400;
      line++
    ) {
      const raw = lines[line - 1] || "",
        s = raw.trim(),
        indent = raw.search(/\S/),
        cob = /\.(cbl|cob)$/i.test(n.file);
      if (!s) continue;
      if (/^(?:}\s*)?else\b/i.test(s) && stack.length) {
        stack.at(-1).otherwise = true;
        continue;
      }
      while (
        stack.length &&
        (cob ? /^END-IF/i.test(s) : indent <= stack.at(-1).indent)
      )
        stack.pop();
      if (stack.some((b) => b.value === b.otherwise)) continue;
      const branch = /^(?:if\s*\(|if\s+)/i.test(s),
        key = n.id + ":" + line;
      if (branch) {
        const value = choices[key] ?? true;
        record(
          line,
          "Branch",
          { condition: s, result: value },
          { branch: key, value },
        );
        stack.push({ indent, value, otherwise: false });
      }
      for (const e of calls.filter((e) => e.line === line)) {
        record(line, e.uncertain ? "Unresolved call" : "Call", {
          callee: nodes.get(e.target)?.label || e.callee,
        },{edgeId:e.id});
        const start = raw.indexOf((e.callee || "") + "(");
        const args =
          start >= 0
            ? (raw.slice(start).match(/\(([^()]*)\)/)?.[1] || "")
                .split(",")
                .map((a) => frame[a.trim()] ?? a.trim())
            : [];
        visit(nodes.get(e.target), [...path, n.id], args);
      }
      const assignment = s.match(
        /^(?:(?:const|let|var)\s+)?([\w]+)\s*=(?!=)\s*(.+)$/,
      );
      if (assignment) {
        const [, variable, expr] = assignment,
          previous = frame[variable];
        frame[variable] = frame[expr] ?? expr;
        record(line, "Assign", {
          variable,
          previous: previous ?? "<unset>",
          next: frame[variable],
        });
      }
      if (/^return\b/i.test(s)) {
        const expression = s.replace(/^return\s*/i, "").replace(/;$/, "");
        frame.return = frame[expression] ?? expression;
        record(line, "Return", { expression, return: frame.return });
        return;
      }
    }
    record(n.end_line, "Exit", {
      active: path.length ? nodes.get(path.at(-1))?.label : "complete",
    });
  }
  visit(nodes.get(entry), []);
  return steps;
}
