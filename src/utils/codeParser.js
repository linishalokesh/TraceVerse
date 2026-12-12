import JSZip from "jszip";
import { parseJava, parseLegacy } from "./languageAdapters";
import { parser as python } from "@lezer/python";
import { parser as javascript } from "@lezer/javascript";

export function maskLiterals(file, source) {
  const parser = /\.py$/i.test(file)
    ? python
    : javascript.configure({ dialect: "ts jsx" });
  const chars = source.split("");
  parser.parse(source).iterate({
    enter(n) {
      if (
        /^(String|TemplateString|Comment|LineComment|BlockComment)$/.test(
          n.name,
        )
      ) {
        for (let i = n.from; i < n.to; i++)
          if (chars[i] !== "\n") chars[i] = " ";
        return false;
      }
    },
  });
  return chars.join("");
}
function parseLezer(file, content) {
  const py = /\.py$/i.test(file);
  const parser = py
    ? python
    : /\.tsx?$/i.test(file)
      ? javascript.configure({ dialect: "ts jsx" })
      : javascript.configure({ dialect: "jsx" });
  const tree = parser.parse(content);
  const nodes = [],
    calls = [],
    publicIds = new Set(),
    bindings = new Map();
  const line = (offset) => content.slice(0, offset).split("\n").length;
  function visit(node, owner) {
    if (node.type.isError)
      throw Error("Syntax error near line " + line(node.from));
    if (
      [
        "FunctionDefinition",
        "FunctionDeclaration",
        "MethodDeclaration",
        "ArrowFunction",
      ].includes(node.name)
    ) {
      const name =
        node.getChild("VariableName") ||
        node.getChild("VariableDefinition") ||
        node.getChild("PropertyDefinition") ||
        node.parent?.getChild("VariableDefinition");
      const label = name ? content.slice(name.from, name.to) : "(anonymous)";
      const start_line = line(node.from),
        end_line = line(
          node.from + content.slice(node.from, node.to).trimEnd().length,
        );
      owner = {
        id: "fn:" + file + ":" + node.from,
        label,
        file,
        kind: "function",
        start_line,
        end_line,
        metrics: { loc: end_line - start_line + 1, complexity: 1 },
      };
      nodes.push(owner);
      if (
        ["Script", "Program", "ExportDeclaration"].includes(node.parent?.name)
      )
        publicIds.add(owner.id);
      const params = node.getChild("ParamList");
      bindings.set(
        owner.id,
        new Set(
          params
            ? content.slice(params.from, params.to).match(/[A-Za-z_]\w*/g)
            : [],
        ),
      );
    }
    if (
      owner &&
      [
        "IfStatement",
        "ForStatement",
        "WhileStatement",
        "ExceptClause",
        "CatchClause",
        "ConditionalExpression",
      ].includes(node.name)
    )
      owner.metrics.complexity++;
    if (owner && node.name === "CallExpression") {
      const target = node.firstChild;
      calls.push({
        source: owner.id,
        callee: content.slice(target.from, target.to),
        line: line(node.from),
        kind: "call",
        shadowed: bindings
          .get(owner.id)
          ?.has(content.slice(target.from, target.to)),
      });
    }
    for (let child = node.firstChild; child; child = child.nextSibling)
      visit(child, owner);
  }
  visit(tree.topNode, null);
  const edges = calls.map((call, i) => {
    const matches = nodes.filter(
      (n) =>
        n.label === call.callee &&
        publicIds.has(n.id) &&
        !bindings.get(call.source)?.has(call.callee),
    );
    const target = matches.length === 1 ? matches[0].id : null;
    return { ...call, id: "e:" + file + ":" + i, target, uncertain: !target };
  });
  return {
    project: { name: file, language: py ? "Python" : "JavaScript/TypeScript" },
    files: { [file]: content },
    nodes,
    edges,
    districts: [],
    workflows: [],
  };
}
export const adapters = [
  { name: "Python", extensions: ["py"], parse: parseLezer },
  {
    name: "JavaScript / TypeScript",
    extensions: ["js", "jsx", "ts", "tsx"],
    parse: parseLezer,
  },
  { name: "Java", extensions: ["java"], parse: parseJava },
  ...Object.entries({
    COBOL: ["cbl", "cob"],
    Fortran: ["f90"],
    SQL: ["sql"],
  }).map(([name, extensions]) => ({
    name,
    extensions,
    parse: (file, text) => parseLegacy(file, text, name),
  })),
];
const adapterFor = (file) =>
  adapters.find((a) =>
    a.extensions.includes(file.split(".").pop().toLowerCase()),
  );
export const supportedPath = (file) =>
  !!adapterFor(file) &&
  !/(^|\/)(node_modules|dist|build|\.git|vendor|__MACOSX|\.venv)\//.test(file);
function normalize(path) {
  const parts = [];
  for (const p of path.split("/")) {
    if (p === "..") parts.pop();
    else if (p && p !== ".") parts.push(p);
  }
  return parts.join("/");
}
function imports(file, text) {
  const bindings = new Map(),
    dir = file.split("/").slice(0, -1).join("/");
  for (const line of text.split("\n")) {
    const py = line.match(/^\s*from\s+([.\w]+)\s+import\s+(.+)/),
      js = line.match(/^\s*import\s*\{([^}]+)\}\s*from\s*['"]([^'"]+)/);
    if (py || js) {
      const path = py ? py[1].replace(/^\./, "").replaceAll(".", "/") : js[2];
      for (const item of (py ? py[2] : js[1]).split(",")) {
        const [label, alias] = item.trim().split(/\s+as\s+/);
        bindings.set(alias || label, {
          label,
          paths: [normalize(dir + "/" + path), normalize(path)],
        });
      }
    }
    const namespace = line.match(/^\s*import\s+([\w.]+)(?:\s+as\s+(\w+))?\s*$/);
    const jsNamespace = line.match(
      /^\s*import\s+\*\s+as\s+(\w+)\s+from\s*['"]([^'"]+)/,
    );
    if (namespace || jsNamespace) {
      const path = namespace
          ? namespace[1].replaceAll(".", "/")
          : jsNamespace[2],
        alias = namespace ? namespace[2] || namespace[1] : jsNamespace[1];
      bindings.set(alias, {
        namespace: true,
        paths: [normalize(dir + "/" + path), normalize(path)],
      });
    }
    const java = line.match(/^\s*import\s+(?:static\s+)?([\w.]+);/);
    if (java) {
      const parts = java[1].split(".");
      bindings.set(parts.at(-1), {
        paths: [parts.join("/")],
        label: parts.at(-1),
      });
    }
  }
  return bindings;
}
export function parseProject(name, files) {
  const nodes = [],
    edges = [],
    languages = new Set(),
    warnings = [];
  const projectFiles = Object.fromEntries(
    Object.entries(files).filter(([p]) => supportedPath(p)),
  );
  if (!Object.keys(projectFiles).length)
    throw Error("No supported source files found.");
  for (const [file, source] of Object.entries(projectFiles)) {
    const adapter = adapterFor(file);
    languages.add(adapter.name);
    try {
      const part = adapter.parse(file, source);
      nodes.push(...part.nodes);
      edges.push(
        ...part.edges.map((e, i) => ({
          ...e,
          id: "edge:" + file + ":" + i,
          file,
        })),
      );
    } catch (error) {
      if (Object.keys(projectFiles).length === 1) throw error;
      warnings.push(file + ": " + error.message);
    }
  }
  // Route decorators describe incoming API dependencies at their declaration site.
  for (const n of [...nodes]) {
    if (n.kind !== "function" || !n.file.endsWith(".py")) continue;
    const lines = projectFiles[n.file].split("\n");
    let index = n.start_line - 2;
    while (index >= 0 && lines[index].trim().startsWith("@")) {
      const route = lines[index].match(
        /^\s*@(?:app|router|api)\.(get|post|put|patch|delete)\(\s*['"]([^'"]+)['"]/i,
      );
      if (route) {
        const id = "route:" + n.file + ":" + index;
        nodes.push({
          id,
          file: n.file,
          label: route[1].toUpperCase() + " " + route[2],
          kind: "system",
          nodeType: "api",
          start_line: index + 1,
          end_line: index + 1,
          metrics: { loc: 1, complexity: 0 },
        });
        edges.push({
          id: id + ":handler",
          file: n.file,
          source: id,
          target: n.id,
          kind: "endpoint",
          line: index + 1,
          uncertain: false,
        });
      }
      index--;
    }
  }
  const maps = new Map(
    Object.entries(projectFiles).map(([file, text]) => [
      file,
      imports(file, text),
    ]),
  );
  for (const e of edges) {
    if (!e.callee || e.target || e.shadowed) continue;
    const parts = e.callee.split("."),
      registry = maps.get(e.file),
      java = e.file.endsWith(".java");
    let binding = registry.get(e.callee);
    if (parts.length === 2) {
      const ns = registry.get(parts[0]);
      if (ns && (ns.namespace || java))
        binding = { paths: ns.paths, label: parts[1] };
    }
    if (e.operation === "CALL") {
      const programs = Object.entries(projectFiles).filter(
        ([f, s]) =>
          /\.(cbl|cob)$/i.test(f) &&
          s.match(/PROGRAM-ID\.\s+([\w-]+)/i)?.[1].toUpperCase() ===
            e.callee.toUpperCase(),
      );
      if (programs.length === 1) {
        const entry = nodes.find(
          (n) => n.file === programs[0][0] && n.label === "PROCEDURE DIVISION",
        );
        if (entry) {
          e.target = entry.id;
          e.uncertain = false;
          continue;
        }
      }
    }
    const matches = nodes.filter((n) =>
      binding
        ? n.label === binding.label &&
          binding.paths.some((p) => {
            const path = n.file.replace(/\.[^.]+$/, "");
            return (
              path === p ||
              (java && path.endsWith("/" + p)) ||
              normalize(p).replace(/\.[jt]sx?$/, "") === path
            );
          })
        : (/\.(cob|cbl|f90)$/i.test(e.file) || java) &&
          n.file === e.file &&
          n.label.toUpperCase() === e.callee.toUpperCase(),
    );
    if (matches.length === 1) {
      e.target = matches[0].id;
      e.uncertain = false;
      continue;
    }
    const nodeType =
      /^(READ|WRITE|SELECT|INSERT|UPDATE|DELETE)$/.test(e.operation) ||
      /\.(query|execute|findMany|save|findUnique)$/.test(e.callee)
        ? "database"
        : /^(fetch|axios(?:\.\w+)?|requests\.\w+)$/.test(e.callee)
          ? "api"
          : e.operation === "CALL"
            ? "external"
            : null;
    if (nodeType) {
      const id = nodeType + ":" + e.file + ":" + e.callee;
      if (!nodes.some((n) => n.id === id))
        nodes.push({
          id,
          label: e.callee,
          file: e.file,
          kind: "system",
          nodeType,
          start_line: e.line,
          end_line: e.line,
          metrics: { loc: 1, complexity: 0 },
        });
      e.target = id;
      e.kind = nodeType;
      e.uncertain = false;
    }
  }
  return {
    project: { name, language: [...languages].join(", ") },
    files: projectFiles,
    nodes,
    edges,
    warnings,
    districts: Object.keys(projectFiles).map((path) => ({
      id: path,
      name: path,
      path,
    })),
    workflows: [],
  };
}
export const parseSourceToGraph = (file, content) =>
  parseProject(file, { [file]: content });
export async function tryBackend(api, options) {
  if (!api) return null;
  try {
    const r = await fetch(api.replace(/\/$/, "") + "/api/analyze", {
      method: "POST",
      signal: AbortSignal.timeout(6000),
      ...options,
    });
    if (r.ok) {
      const g = await r.json();
      if (
        g.project &&
        g.files &&
        Array.isArray(g.nodes) &&
        Array.isArray(g.edges)
      )
        return g;
    }
  } catch {
    /* local fallback */
  }
  return null;
}
export async function mergeBackendOrLocalGraph(
  input,
  api,
  onProgress = () => {},
) {
  const list = input?.name ? [input] : Array.from(input || []);
  if (!list.length) throw Error("Select a file or folder.");
  const body = new FormData();
  list.forEach((f) =>
    body.append(
      list.length === 1 ? "file" : "files",
      f,
      f.webkitRelativePath || f.name,
    ),
  );
  const backend = await tryBackend(api, { body });
  if (backend) return backend;
  const files = Object.create(null);
  let name = list[0].webkitRelativePath?.split("/")[0] || list[0].name;
  if (list.length === 1 && /\.zip$/i.test(name)) {
    const zip = await JSZip.loadAsync(await list[0].arrayBuffer());
    let bytes = 0;
    for (const e of Object.values(zip.files)) {
      if (!e.dir && supportedPath(e.name)) {
        bytes += e._data?.uncompressedSize || 0;
        if (bytes > 32 * 1024 * 1024 || Object.keys(files).length >= 1000)
          throw Error(
            "Archive exceeds the browser limit of 1,000 source files or 32 MB. Choose a smaller folder.",
          );
        onProgress("Reading " + e.name);
        files[e.name] = await e.async("string");
      }
    }
  } else
    for (const f of list) {
      const path = f.webkitRelativePath || f.name;
      if (supportedPath(path)) {
        const text = await f.text();
        if (!text.trim() || /[\0\ufffd]/.test(text)) {
          if (list.length === 1)
            throw Error("Choose a nonempty text source file.");
          continue;
        }
        files[path] = text;
      }
    }
  return parseProject(name, files);
}
