// TRACEVERSE - SOURCE LEVEL REPLAY ENGINE

const MAX_STEPS = 400;
const MAX_DEPTH = 30;

function isCallEdge(edge) {
  const type =
    edge.originalType ||
    edge.type ||
    edge.kind;

  return ["call", "calls"].includes(type);
}

export function generateReplay(
  g,
  entry,
  choices = {}
) {
  if (!g?.nodes || !g?.edges) {
    return [];
  }

  const steps = [];

  const nodes = new Map(
    g.nodes.map((node) => [node.id, node])
  );

  const files = {
    ...g.files,
    ...g.sourceFiles
  };

  function add(
    node,
    line,
    event,
    diff = {},
    extra = {}
  ) {
    if (steps.length >= MAX_STEPS) return;

    steps.push({
      node: node.id,

      label:
        node.label ||
        node.name ||
        node.id,

      file: node.file,

      line: line || 1,

      event,

      diff,

      simulated: true,

      ...extra
    });
  }

  function visit(node, path, inputs = []) {
    if (
      !node ||
      steps.length >= MAX_STEPS ||
      path.length >= MAX_DEPTH
    ) {
      return;
    }

    // Prevent infinite recursion

    if (path.includes(node.id)) {
      add(
        node,
        node.start_line,
        "Recursive call skipped"
      );

      return;
    }

    const source = files[node.file];

    const callPath = [...path, node.id].map(
      (id) =>
        nodes.get(id)?.label ||
        nodes.get(id)?.name ||
        id
    );

    // Handle missing source code safely

    if (typeof source !== "string") {
      add(
        node,
        node.start_line,
        "Source unavailable",
        {},
        { callPath }
      );

      return;
    }

    const lines = source.split(/\r?\n/);

    const startLine = Math.max(
      1,
      node.start_line || 1
    );

    const endLine = Math.min(
      lines.length,
      node.end_line || lines.length
    );

    // Extract function parameters

    const signature =
      node.signature ||
      lines[startLine - 1] ||
      "";

    const parameters = (
      signature.match(/\(([^)]*)\)/)?.[1] || ""
    )
      .split(",")
      .map((parameter) =>
        parameter.trim().split(/[:= ]/)[0]
      )
      .filter(Boolean);

    const frame = Object.fromEntries(
      parameters.map((parameter, index) => [
        parameter,

        inputs[index] ??
          `<input ${parameter}>`
      ])
    );

    function record(
      line,
      event,
      diff = {},
      extra = {}
    ) {
      add(node, line, event, diff, {
        callPath,

        state: { ...frame },

        ...extra
      });
    }

    record(startLine, "Enter", {
      inputs: { ...frame }
    });

    // Collect call relationships

    const calls = g.edges.filter(
      (edge) =>
        edge.source === node.id &&
        isCallEdge(edge)
    );

    const callsByLine = new Map();

    calls.forEach((edge) => {
      const callLines =
        edge.lines?.length
          ? edge.lines
          : [edge.line];

      callLines
        .filter((line) => line != null)
        .forEach((line) => {
          if (!callsByLine.has(line)) {
            callsByLine.set(line, []);
          }

          callsByLine.get(line).push(edge);
        });
    });

    // Read backend AST branches

    const astBranches = Array.isArray(node.branches)
      ? node.branches
      : [];

    const branchesByLine = new Map();

    astBranches.forEach((branch) => {
      if (!branchesByLine.has(branch.line)) {
        branchesByLine.set(branch.line, []);
      }

      branchesByLine.get(branch.line).push(branch);
    });

    const isPython = /\.py$/i.test(node.file);

    const isCobol = /\.(cbl|cob)$/i.test(
      node.file
    );

    const stack = [];

    // Replay source code line by line

    for (
      let line = startLine;
      line <= endLine &&
      steps.length < MAX_STEPS;
      line++
    ) {
      const raw = lines[line - 1] || "";
      const text = raw.trim();

      if (!text) continue;

      const indent = raw.search(/\S/);

      const astAtLine =
        branchesByLine.get(line) || [];

      const astCondition = astAtLine.find(
        (branch) =>
          branch.type === "if" ||
          branch.type === "elif"
      );

      const isElse =
        /^(?:}\s*)?else\b/i.test(text);

      const isElif =
        /^elif\b/i.test(text) ||
        /^(?:}\s*)?else\s+if\b/i.test(text);

      // Handle completed branch scopes

      while (stack.length) {
        const previous = stack.at(-1);

        if (isCobol) {
          if (/^END-IF/i.test(text)) {
            stack.pop();
            continue;
          }

          break;
        }

        if (indent < previous.indent) {
          stack.pop();
          continue;
        }

        if (
          indent === previous.indent &&
          !isElse &&
          !isElif
        ) {
          stack.pop();
          continue;
        }

        break;
      }

      // Handle else and elif branches

      if (
        (isElse || isElif) &&
        stack.length &&
        (
          isCobol ||
          stack.at(-1).indent === indent
        )
      ) {
        const previous = stack.at(-1);

        const parentSkipped = stack
          .slice(0, -1)
          .some((branch) => !branch.active);

        if (parentSkipped || previous.taken) {
          previous.active = false;
          continue;
        }

        if (isElif) {
          const key = `${node.id}:${line}`;

          const value = choices[key] ?? true;

          previous.active = value;
          previous.taken = value;

          record(
            line,
            "Branch",
            {
              condition:
                astCondition?.condition ||
                text,

              result: value
            },
            {
              branch: key,
              value
            }
          );
        } else {
          previous.active = true;
          previous.taken = true;

          record(line, "Else", {
            result: true
          });
        }

        continue;
      }

      // Skip inactive conditional blocks

      if (
        stack.some((branch) => !branch.active)
      ) {
        continue;
      }

      // Interactive if condition

      const isIf =
        astCondition?.type === "if" ||
        /^if(?:\s|\()/i.test(text);

      if (isIf) {
        const key = `${node.id}:${line}`;

        const value = choices[key] ?? true;

        record(
          line,
          "Branch",
          {
            condition:
              astCondition?.condition ||
              text,

            result: value
          },
          {
            branch: key,
            value
          }
        );

        stack.push({
          indent,
          active: value,
          taken: value
        });
      }

      // Display other AST control-flow points

      for (const branch of astAtLine) {
        if (
          ["if", "elif", "else", "return"].includes(
            branch.type
          )
        ) {
          continue;
        }

        record(line, "Control Flow", {
          type: branch.type,

          condition:
            branch.condition || branch.type,

          depth: branch.depth,

          endLine: branch.end_line
        });
      }

      // Replay resolved function calls

      for (
        const edge of callsByLine.get(line) || []
      ) {
        const target = nodes.get(edge.target);

        const callee =
          target?.label ||
          target?.name ||
          edge.callee ||
          edge.target ||
          "Unknown";

        record(
          line,

          edge.uncertain || !target
            ? "Unresolved call"
            : "Call",

          { callee },

          {
            edgeId: edge.id
          }
        );

        // Do not execute uncertain dependencies

        if (edge.uncertain || !target) {
          continue;
        }

        const callName =
          edge.callee ||
          target.name ||
          target.label ||
          "";

        const callStart = raw.indexOf(
          `${callName}(`
        );

        const args =
          callStart >= 0
            ? (
                raw
                  .slice(callStart)
                  .match(/\(([^()]*)\)/)?.[1] ||
                ""
              )
                .split(",")
                .map((argument) => argument.trim())
                .filter(Boolean)
                .map(
                  (argument) =>
                    frame[argument] ?? argument
                )
            : [];

        visit(
          target,
          [...path, node.id],
          args
        );
      }

      // Simulate variable assignments

      const assignment = text.match(
        /^(?:(?:const|let|var)\s+)?([\w]+)\s*=(?!=)\s*(.+)$/
      );

      if (assignment) {
        const [, variable, expression] =
          assignment;

        const previous = frame[variable];

        frame[variable] =
          frame[expression] ?? expression;

        record(line, "Assign", {
          variable,

          previous:
            previous ?? "<unset>",

          next: frame[variable]
        });
      }

      // Simulate return statements

      if (/^return\b/i.test(text)) {
        const expression = text
          .replace(/^return\s*/i, "")
          .replace(/;$/, "");

        frame.return =
          frame[expression] ?? expression;

        record(line, "Return", {
          expression,

          return: frame.return
        });

        return;
      }

      // Display Python exception points

      if (
        isPython &&
        /^raise\b/.test(text)
      ) {
        record(line, "Raise", {
          expression: text
        });

        return;
      }
    }

    record(endLine, "Exit", {
      active: path.length
        ? nodes.get(path.at(-1))?.label
        : "complete"
    });
  }

  visit(nodes.get(entry), []);

  return steps;
}