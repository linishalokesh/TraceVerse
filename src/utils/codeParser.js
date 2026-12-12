import JSZip from "jszip";

import {
  parseJava,
  parseLegacy
} from "./languageAdapters";

import {
  parser as python
} from "@lezer/python";

import {
  parser as javascript
} from "@lezer/javascript";

/* =========================================
   TRACEVERSE - UNIFIED SOURCE CODE PARSER
========================================= */

const FUNCTION_TYPES = new Set([
  "FunctionDefinition",
  "FunctionDeclaration",
  "FunctionExpression",
  "MethodDeclaration",
  "ArrowFunction"
]);

const BRANCH_TYPES = {
  IfStatement: "if",
  ForStatement: "for",
  WhileStatement: "while",
  DoStatement: "while",
  ExceptClause: "except",
  CatchClause: "catch",
  TryStatement: "try",
  FinallyClause: "finally",
  ConditionalExpression: "conditional",
  SwitchStatement: "switch",
  ReturnStatement: "return",
  ThrowStatement: "raise",
  RaiseStatement: "raise"
};

/* =========================================
   FILE PATH UTILITIES
========================================= */

function normalize(path) {
  const parts = [];

  for (const part of String(path || "")
    .replace(/\\/g, "/")
    .split("/")) {

    if (part === "..") {
      parts.pop();
    } else if (part && part !== ".") {
      parts.push(part);
    }
  }

  return parts.join("/");
}

function withoutExtension(path) {
  return normalize(path).replace(
    /\.(py|js|jsx|ts|tsx|mjs|cjs|java|sql|cbl|cob|f90)$/i,
    ""
  );
}

function getDirectory(file) {
  return normalize(file)
    .split("/")
    .slice(0, -1)
    .join("/");
}

function getFileName(file) {
  return normalize(file)
    .split("/")
    .pop();
}

function isPython(file) {
  return /\.py$/i.test(file);
}

function isJavaScript(file) {
  return /\.(js|jsx|ts|tsx|mjs|cjs)$/i.test(file);
}

/* =========================================
   SELECT LANGUAGE PARSER
========================================= */

function getParser(file) {
  if (isPython(file)) {
    return python;
  }

  return javascript.configure({
    dialect: /\.tsx?$/i.test(file)
      ? "ts jsx"
      : "jsx"
  });
}

/* =========================================
   MASK STRINGS AND COMMENTS
========================================= */

export function maskLiterals(file, source) {
  const parser = getParser(file);

  const chars = source.split("");

  parser.parse(source).iterate({
    enter(node) {
      if (
        /^(String|TemplateString|Comment|LineComment|BlockComment)$/
          .test(node.name)
      ) {
        for (
          let i = node.from;
          i < node.to;
          i++
        ) {
          if (chars[i] !== "\n") {
            chars[i] = " ";
          }
        }

        return false;
      }
    }
  });

  return chars.join("");
}

/* =========================================
   SOURCE LINE LOOKUP
========================================= */

function createLineLookup(content) {
  const starts = [0];

  for (let i = 0; i < content.length; i++) {
    if (content[i] === "\n") {
      starts.push(i + 1);
    }
  }

  return function getLine(offset) {
    let low = 0;
    let high = starts.length - 1;

    while (low <= high) {
      const middle = Math.floor(
        (low + high) / 2
      );

      if (starts[middle] <= offset) {
        low = middle + 1;
      } else {
        high = middle - 1;
      }
    }

    return high + 1;
  };
}

/* =========================================
   FUNCTION NAME DETECTION
========================================= */

function getFunctionName(node, content) {
  const directName =
    node.getChild("VariableName") ||
    node.getChild("VariableDefinition") ||
    node.getChild("PropertyDefinition") ||
    node.getChild("PropertyName");

  if (
    directName &&
    node.name !== "ArrowFunction"
  ) {
    return content.slice(
      directName.from,
      directName.to
    );
  }

  let parent = node.parent;

  for (
    let depth = 0;
    parent && depth < 3;
    depth++, parent = parent.parent
  ) {
    if (
      [
        "VariableDeclaration",
        "VariableDeclarator",
        "Property",
        "PropertyDeclaration"
      ].includes(parent.name)
    ) {
      const name =
        parent.getChild("VariableDefinition") ||
        parent.getChild("PropertyDefinition") ||
        parent.getChild("PropertyName");

      if (name) {
        return content.slice(
          name.from,
          name.to
        );
      }
    }

    if (
      [
        "AssignmentExpression",
        "AssignStatement"
      ].includes(parent.name)
    ) {
      const target = parent.firstChild;

      if (target) {
        const value = content.slice(
          target.from,
          target.to
        );

        const parts = value.split(".");

        return parts[parts.length - 1];
      }
    }

    if (
      FUNCTION_TYPES.has(parent.name)
    ) {
      break;
    }
  }

  return "(anonymous)";
}

/* =========================================
   EXTRACT BRANCH CONDITION
========================================= */

function getBranchCondition(node, content) {
  const condition =
    node.getChild("ParenthesizedExpression") ||
    node.getChild("BinaryExpression") ||
    node.getChild("CompareExpression") ||
    node.getChild("VariableName");

  if (condition) {
    return content.slice(
      condition.from,
      condition.to
    ).trim();
  }

  return content
    .slice(node.from, node.to)
    .split("\n")[0]
    .trim()
    .slice(0, 200);
}

/* =========================================
   PARSE PYTHON / JAVASCRIPT / TYPESCRIPT
========================================= */

function parseLezer(file, content) {
  const parser = getParser(file);

  const tree = parser.parse(content);

  const getLine = createLineLookup(content);

  const nodes = [];
  const calls = [];
  const warnings = [];

  const bindings = new Map();

  const moduleId = "module:" + file;

  /* MODULE ENTRY SYMBOL */

  const moduleNode = {
    id: moduleId,

    label: getFileName(file),

    name: getFileName(file),

    file,

    type: "module",

    kind: "module",

    language: isPython(file)
      ? "Python"
      : "JavaScript/TypeScript",

    start_line: 1,

    end_line: getLine(content.length),

    parent: null,

    branches: [],

    tags: [],

    metrics: {
      loc: getLine(content.length),
      complexity: 1
    }
  };

  nodes.push(moduleNode);

  bindings.set(moduleId, new Set());

  /* RECURSIVE AST TRAVERSAL */

  function visit(node, owner) {
    if (node.type.isError) {
      warnings.push(
        `${file}: Syntax issue near line ${getLine(node.from)}`
      );

      return;
    }

    /* FUNCTION DETECTION */

    if (FUNCTION_TYPES.has(node.name)) {
      const label = getFunctionName(
        node,
        content
      );

      const start_line = getLine(node.from);

      const end_line = getLine(
        Math.max(node.from, node.to - 1)
      );

      const parentId = owner?.id || moduleId;

      const type =
        node.name === "MethodDeclaration"
          ? "method"
          : "function";

      const tags = [];

      if (
        /^(main|run|start|init|bootstrap|app)$/i
          .test(label)
      ) {
        tags.push("entrypoint");
      }

      owner = {
        id: "fn:" + file + ":" + node.from,

        label,

        name: label,

        file,

        type,

        kind: type,

        parent: parentId,

        language: moduleNode.language,

        start_line,

        end_line,

        signature: content
          .slice(node.from, node.to)
          .split("\n")[0]
          .trim()
          .slice(0, 250),

        branches: [],

        tags,

        metrics: {
          loc: end_line - start_line + 1,
          complexity: 1
        }
      };

      nodes.push(owner);

      const params = node.getChild("ParamList");

      bindings.set(
        owner.id,

        new Set(
          params
            ? (
                content
                  .slice(params.from, params.to)
                  .match(/[A-Za-z_$][\w$]*/g) || []
              )
            : []
        )
      );
    }

    /* TRACK LOCAL VARIABLE SHADOWING */

    if (
      owner &&
      node.name === "VariableDeclaration"
    ) {
      for (
        let child = node.firstChild;
        child;
        child = child.nextSibling
      ) {
        if (
          child.name === "VariableDefinition"
        ) {
          const name = content.slice(
            child.from,
            child.to
          );

          bindings.get(owner.id)?.add(name);
        }
      }
    }

    /* CONTROL-FLOW DETECTION */

    const branchType = BRANCH_TYPES[node.name];

    if (owner && branchType) {
      if (
        !["return", "raise", "try", "finally"]
          .includes(branchType)
      ) {
        owner.metrics.complexity++;
      }

      owner.branches.push({
        type: branchType,

        line: getLine(node.from),

        end_line: getLine(
          Math.max(node.from, node.to - 1)
        ),

        condition: getBranchCondition(
          node,
          content
        ),

        calls: []
      });
    }

    /* FUNCTION CALL DETECTION */

    if (
      owner &&
      node.name === "CallExpression"
    ) {
      const target = node.firstChild;

      if (target) {
        const callee = content
          .slice(target.from, target.to)
          .trim()
          .replace(/\s*\.\s*/g, ".");

        if (callee) {
          calls.push({
            source: owner.id,

            callee,

            file,

            line: getLine(node.from),

            kind: "call",

            type: "call",

            shadowed:
              bindings
                .get(owner.id)
                ?.has(callee) || false
          });
        }
      }
    }

    /* VISIT CHILD AST NODES */

    for (
      let child = node.firstChild;
      child;
      child = child.nextSibling
    ) {
      visit(child, owner);
    }
  }

  visit(tree.topNode, moduleNode);

  /* SAME-FILE CALL RESOLUTION */

  const edges = calls.map((call, index) => {
    const matches = nodes.filter(
      (node) =>
        node.label === call.callee &&
        node.kind === "function"
    );

    const sourceNode = nodes.find(
      (node) => node.id === call.source
    );

    const localMatches = matches.filter(
      (node) =>
        node.parent === sourceNode?.id
    );

    const siblingMatches = matches.filter(
      (node) =>
        node.parent === sourceNode?.parent
    );

    const moduleMatches = matches.filter(
      (node) =>
        node.parent === moduleId
    );

    let target = null;

    if (localMatches.length === 1) {
      target = localMatches[0].id;
    } else if (!call.shadowed) {
      if (siblingMatches.length === 1) {
        target = siblingMatches[0].id;
      } else if (moduleMatches.length === 1) {
        target = moduleMatches[0].id;
      }
    }

    return {
      ...call,

      id: "e:" + file + ":" + index,

      target,

      uncertain: !target,

      confidence: target ? 0.9 : 0
    };
  });

  /* REMOVE UNUSED MODULE ENTRY POINTS */

  const moduleHasCalls = edges.some(
    (edge) => edge.source === moduleId
  );

  if (moduleHasCalls) {
    moduleNode.tags.push("entrypoint");
  }

  return {
    project: {
      name: file,

      language: moduleNode.language
    },

    files: {
      [file]: content
    },

    nodes,

    edges,

    warnings,

    districts: [],

    workflows: []
  };
}

/* =========================================
   SUPPORTED LANGUAGE ADAPTERS
========================================= */

export const adapters = [
  {
    name: "Python",

    extensions: ["py"],

    parse: parseLezer
  },

  {
    name: "JavaScript / TypeScript",

    extensions: [
      "js",
      "jsx",
      "ts",
      "tsx",
      "mjs",
      "cjs"
    ],

    parse: parseLezer
  },

  {
    name: "Java",

    extensions: ["java"],

    parse: parseJava
  },

  ...Object.entries({
    COBOL: ["cbl", "cob"],

    Fortran: ["f90"],

    SQL: ["sql"]
  }).map(([name, extensions]) => ({
    name,

    extensions,

    parse: (file, text) =>
      parseLegacy(file, text, name)
  }))
];

/* =========================================
   FILE SUPPORT VALIDATION
========================================= */

const adapterFor = (file) =>
  adapters.find((adapter) =>
    adapter.extensions.includes(
      file.split(".").pop().toLowerCase()
    )
  );

export const supportedPath = (file) =>
  Boolean(adapterFor(file)) &&
  !/(^|\/)(node_modules|dist|build|\.git|vendor|__MACOSX|\.venv|venv|__pycache__|coverage)\//
    .test(normalize(file));

/* =========================================
   IMPORT PATH RESOLUTION
========================================= */

function getImportPaths(file, path) {
  const directory = getDirectory(file);

  const paths = path.startsWith(".")
    ? [
        normalize(directory + "/" + path)
      ]
    : [
        normalize(path),

        normalize(directory + "/" + path)
      ];

  return [...new Set(paths)];
}

/* =========================================
   IMPORT BINDING DETECTION
========================================= */

function imports(file, text) {
  const bindings = new Map();

  /* PYTHON NAMED IMPORTS */

  if (isPython(file)) {
    const pythonImports =
      /^\s*from\s+([.\w]+)\s+import\s+([^\n]+)/gm;

    for (
      const match of text.matchAll(pythonImports)
    ) {
      const path = match[1]
        .replace(/^\./, "")
        .replaceAll(".", "/");

      const items = match[2]
        .replace(/[()]/g, "")
        .split(",");

      for (const item of items) {
        const [label, alias] = item
          .trim()
          .split(/\s+as\s+/);

        if (!label) continue;

        bindings.set(alias || label, {
          label,

          paths: getImportPaths(file, path)
        });
      }
    }

    /* PYTHON NAMESPACE IMPORTS */

    const namespaceImports =
      /^\s*import\s+([\w.]+)(?:\s+as\s+(\w+))?\s*$/gm;

    for (
      const match of text.matchAll(namespaceImports)
    ) {
      const path = match[1].replaceAll(".", "/");

      const alias = match[2] || match[1];

      bindings.set(alias, {
        namespace: true,

        paths: getImportPaths(file, path)
      });
    }
  }

  /* JAVASCRIPT / TYPESCRIPT IMPORTS */

  if (isJavaScript(file)) {
    /* NAMED IMPORTS */

    const namedImports =
      /\bimport\s+(?:type\s+)?\{([^}]+)\}\s*from\s*["']([^"']+)["']/g;

    for (
      const match of text.matchAll(namedImports)
    ) {
      const paths = getImportPaths(
        file,
        match[2]
      );

      for (const item of match[1].split(",")) {
        const [label, alias] = item
          .trim()
          .split(/\s+as\s+/);

        if (!label) continue;

        bindings.set(alias || label, {
          label,

          paths
        });
      }
    }

    /* DEFAULT IMPORTS */

    const defaultImports =
      /\bimport\s+([A-Za-z_$][\w$]*)\s*(?:,\s*\{[^}]*\})?\s*from\s*["']([^"']+)["']/g;

    for (
      const match of text.matchAll(defaultImports)
    ) {
      bindings.set(match[1], {
        label: match[1],

        default: true,

        paths: getImportPaths(
          file,
          match[2]
        )
      });
    }

    /* NAMESPACE IMPORTS */

    const namespaceImports =
      /\bimport\s+\*\s+as\s+([\w$]+)\s+from\s*["']([^"']+)["']/g;

    for (
      const match of text.matchAll(namespaceImports)
    ) {
      bindings.set(match[1], {
        namespace: true,

        paths: getImportPaths(
          file,
          match[2]
        )
      });
    }

    /* COMMONJS DESTRUCTURED REQUIRE */

    const destructuredRequire =
      /\b(?:const|let|var)\s*\{([^}]+)\}\s*=\s*require\s*\(\s*["']([^"']+)["']\s*\)/g;

    for (
      const match of text.matchAll(
        destructuredRequire
      )
    ) {
      const paths = getImportPaths(
        file,
        match[2]
      );

      for (const item of match[1].split(",")) {
        const [label, alias] = item
          .trim()
          .split(/\s*:\s*/);

        if (!label) continue;

        bindings.set(alias || label, {
          label,

          paths
        });
      }
    }

    /* COMMONJS NAMESPACE REQUIRE */

    const namespaceRequire =
      /\b(?:const|let|var)\s+([\w$]+)\s*=\s*require\s*\(\s*["']([^"']+)["']\s*\)/g;

    for (
      const match of text.matchAll(
        namespaceRequire
      )
    ) {
      bindings.set(match[1], {
        label: match[1],

        namespace: true,

        default: true,

        paths: getImportPaths(
          file,
          match[2]
        )
      });
    }
  }

  /* JAVA IMPORTS */

  if (/\.java$/i.test(file)) {
    const javaImports =
      /^\s*import\s+(?:static\s+)?([\w.]+);/gm;

    for (
      const match of text.matchAll(javaImports)
    ) {
      const parts = match[1].split(".");

      const label = parts[parts.length - 1];

      bindings.set(label, {
        label,

        paths: [parts.join("/")]
      });
    }
  }

  return bindings;
}

/* =========================================
   MATCH IMPORTED SOURCE FILE
========================================= */

function matchesImportPath(file, paths) {
  const actual = withoutExtension(file);

  return paths.some((path) => {
    const expected = withoutExtension(path);

    return (
      actual === expected ||
      actual === expected + "/index" ||
      actual === expected + "/__init__"
    );
  });
}

/* =========================================
   DETECT DEFAULT EXPORT
========================================= */

function getDefaultExportName(source) {
  if (!source) return null;

  const declaration = source.match(
    /\bexport\s+default\s+(?:async\s+)?(?:function|class)\s+([\w$]+)/
  );

  if (declaration) {
    return declaration[1];
  }

  const reference = source.match(
    /\bexport\s+default\s+([\w$]+)\s*(?:;|$)/m
  );

  if (reference) {
    return reference[1];
  }

  const commonJS = source.match(
    /\bmodule\.exports\s*=\s*([\w$]+)\s*(?:;|$)/m
  );

  if (commonJS) {
    return commonJS[1];
  }

  return null;
}

/* =========================================
   RESOLVE IMPORTED FUNCTION CALL
========================================= */

function resolveImportedCall(
  edge,
  nodes,
  projectFiles,
  registry
) {
  const callee = edge.callee;

  if (!callee || !registry) {
    return null;
  }

  const parts = callee.split(".");

  let binding = registry.get(callee);

  if (parts.length === 2) {
    const namespace = registry.get(parts[0]);

    if (namespace?.namespace) {
      binding = {
        paths: namespace.paths,

        label: parts[1]
      };
    }
  }

  if (!binding) {
    return null;
  }

  const candidates = nodes.filter(
    (node) =>
      node.file &&
      !node.nodeType &&
      [
        "function",
        "method",
        "procedure"
      ].includes(node.type || node.kind) &&
      matchesImportPath(
        node.file,
        binding.paths
      )
  );

  if (binding.default) {
    const defaults = candidates.filter(
      (node) => {
        const exportName =
          getDefaultExportName(
            projectFiles[node.file]
          );

        return (
          exportName &&
          node.label === exportName
        );
      }
    );

    if (defaults.length === 1) {
      return defaults[0];
    }
  }

  const matches = candidates.filter(
    (node) =>
      node.label === binding.label
  );

  return matches.length === 1
    ? matches[0]
    : null;
}

/* =========================================
   PARSE ENTIRE REPOSITORY
========================================= */

export function parseProject(name, files) {
  const nodes = [];
  const edges = [];
  const warnings = [];

  const languages = new Set();

  const projectFiles = Object.fromEntries(
    Object.entries(files)
      .map(([path, source]) => [
        normalize(path),
        source
      ])
      .filter(
        ([path, source]) =>
          supportedPath(path) &&
          typeof source === "string"
      )
  );

  const fileEntries = Object.entries(
    projectFiles
  );

  if (!fileEntries.length) {
    throw Error(
      "No supported source files found."
    );
  }

  /* PARSE EACH SOURCE FILE */

  for (const [file, source] of fileEntries) {
    const adapter = adapterFor(file);

    languages.add(adapter.name);

    try {
      const part = adapter.parse(
        file,
        source
      );

      nodes.push(...part.nodes);

      edges.push(
        ...part.edges.map((edge, index) => ({
          ...edge,

          id: "edge:" + file + ":" + index,

          file
        }))
      );

      if (Array.isArray(part.warnings)) {
        warnings.push(...part.warnings);
      }
    } catch (error) {
      if (fileEntries.length === 1) {
        throw error;
      }

      warnings.push(
        file + ": " + error.message
      );
    }
  }

  /* =========================================
     PYTHON API ROUTE DETECTION
  ========================================= */

  for (const node of [...nodes]) {
    if (
      node.kind !== "function" ||
      !node.file?.endsWith(".py")
    ) {
      continue;
    }

    const lines =
      projectFiles[node.file].split("\n");

    let index = node.start_line - 2;

    while (
      index >= 0 &&
      lines[index].trim().startsWith("@")
    ) {
      const route = lines[index].match(
        /^\s*@(?:app|router|api)\.(get|post|put|patch|delete)\(\s*['"]([^'"]+)['"]/i
      );

      if (route) {
        const id =
          "route:" + node.file + ":" + index;

        nodes.push({
          id,

          file: node.file,

          label:
            route[1].toUpperCase() +
            " " +
            route[2],

          kind: "system",

          type: "system",

          nodeType: "api",

          start_line: index + 1,

          end_line: index + 1,

          metrics: {
            loc: 1,
            complexity: 0
          }
        });

        edges.push({
          id: id + ":handler",

          file: node.file,

          source: id,

          target: node.id,

          kind: "endpoint",

          type: "endpoint",

          line: index + 1,

          uncertain: false
        });

        node.tags = [
          ...new Set([
            ...(node.tags || []),
            "entrypoint"
          ])
        ];
      }

      index--;
    }
  }

  /* =========================================
     BUILD IMPORT REGISTRIES
  ========================================= */

  const importMaps = new Map(
    fileEntries.map(([file, source]) => [
      file,

      imports(file, source)
    ])
  );

  const nodeMap = new Map(
    nodes.map((node) => [
      node.id,
      node
    ])
  );

  const nodesByFile = new Map();

  nodes.forEach((node) => {
    if (!nodesByFile.has(node.file)) {
      nodesByFile.set(node.file, []);
    }

    nodesByFile
      .get(node.file)
      .push(node);
  });

  /* =========================================
     CROSS-FILE DEPENDENCY RESOLUTION
  ========================================= */

  for (const edge of edges) {
    if (
      !edge.callee ||
      edge.target
    ) {
      continue;
    }

    const registry =
      importMaps.get(edge.file);

    const callee = edge.callee;

    const sourceNode =
      nodeMap.get(edge.source);

    const sameFileNodes =
      nodesByFile.get(edge.file) || [];

    const java =
      /\.java$/i.test(edge.file);

    /* RESOLVE LOCAL FUNCTIONS */

    if (
      !edge.shadowed &&
      /^[A-Za-z_$][\w$]*$/.test(callee)
    ) {
      const matches = sameFileNodes.filter(
        (node) =>
          node.label === callee &&
          !node.nodeType &&
          [
            "function",
            "method",
            "procedure"
          ].includes(
            node.type || node.kind
          ) &&
          (
            node.parent === sourceNode?.id ||
            node.parent === sourceNode?.parent ||
            node.parent === "module:" + edge.file
          )
      );

      if (matches.length === 1) {
        edge.target = matches[0].id;

        edge.type = "call";

        edge.kind = "call";

        edge.uncertain = false;

        edge.confidence = 0.9;

        edge.reason =
          "Same-file lexical resolution";

        continue;
      }
    }

    /* RESOLVE IMPORTED FUNCTIONS */

    if (!edge.shadowed) {
      const imported = resolveImportedCall(
        edge,
        nodes,
        projectFiles,
        registry
      );

      if (imported) {
        edge.target = imported.id;

        edge.kind = "call";

        edge.type = "call";

        edge.uncertain = false;

        edge.confidence = 0.9;

        edge.reason =
          "Resolved through repository import";

        continue;
      }
    }

    /* RESOLVE COBOL PROGRAM CALLS */

    if (edge.operation === "CALL") {
      const programs = fileEntries.filter(
        ([file, source]) =>
          /\.(cbl|cob)$/i.test(file) &&
          source
            .match(/PROGRAM-ID\.\s+([\w-]+)/i)?.[1]
            .toUpperCase() ===
            callee.toUpperCase()
      );

      if (programs.length === 1) {
        const entry = nodes.find(
          (node) =>
            node.file === programs[0][0] &&
            node.label === "PROCEDURE DIVISION"
        );

        if (entry) {
          edge.target = entry.id;

          edge.type = "call";

          edge.kind = "call";

          edge.uncertain = false;

          edge.confidence = 0.9;

          continue;
        }
      }
    }

    /* JAVA AND LEGACY LOCAL CALLS */

    if (
      java ||
      /\.(cob|cbl|f90)$/i.test(edge.file)
    ) {
      const matches = sameFileNodes.filter(
        (node) =>
          !node.nodeType &&
          node.label?.toUpperCase() ===
            callee.toUpperCase()
      );

      if (matches.length === 1) {
        edge.target = matches[0].id;

        edge.kind = "call";

        edge.type = "call";

        edge.uncertain = false;

        edge.confidence = 0.8;

        continue;
      }
    }

    /* JAVA IMPORTED CALLS */

    if (java && registry) {
      const parts = callee.split(".");

      const binding = registry.get(parts[0]);

      if (binding && parts.length === 2) {
        const matches = nodes.filter(
          (node) =>
            node.label === parts[1] &&
            binding.paths.some((path) =>
              withoutExtension(node.file)
                .endsWith(path)
            )
        );

        if (matches.length === 1) {
          edge.target = matches[0].id;

          edge.kind = "call";

          edge.type = "call";

          edge.uncertain = false;

          edge.confidence = 0.8;

          continue;
        }
      }
    }

    /* =========================================
       EXTERNAL API / DATABASE OPERATIONS
    ========================================= */

    const databaseOperation =
      /^(READ|WRITE|SELECT|INSERT|UPDATE|DELETE)$/
        .test(edge.operation || "") ||
      /\.(query|execute|findMany|save|findUnique|findOne|findById|create|updateOne|deleteOne)$/
        .test(callee);

    const apiOperation =
      /^(fetch|axios(?:\.\w+)?|requests\.\w+)$/
        .test(callee);

    const nodeType = databaseOperation
      ? "database"
      : apiOperation
        ? "api"
        : edge.operation === "CALL"
          ? "external"
          : null;

    if (nodeType) {
      const id =
        nodeType +
        ":" +
        edge.file +
        ":" +
        callee;

      if (!nodeMap.has(id)) {
        const systemNode = {
          id,

          label: callee,

          name: callee,

          file: edge.file,

          kind: "system",

          type: "system",

          nodeType,

          external: true,

          start_line: edge.line,

          end_line: edge.line,

          branches: [],

          tags: [],

          metrics: {
            loc: 1,
            complexity: 0
          }
        };

        nodes.push(systemNode);

        nodeMap.set(id, systemNode);
      }

      edge.target = id;

      /*
        Preserve the semantic classification.

        External API/database operations are
        not internal function-call edges.
      */

      edge.kind = nodeType;

      edge.type = nodeType;

      edge.uncertain = false;

      edge.confidence = 0.7;

      edge.reason =
        "Recognized external operation";

      continue;
    }

    /* PRESERVE UNRESOLVED CALLS */

    edge.target = null;

    edge.uncertain = true;

    edge.confidence = 0;

    edge.reason =
      "No unambiguous repository symbol found";
  }

  /* =========================================
     FINAL EDGE NORMALIZATION
  ========================================= */

  const normalizedEdges = edges.map(
    (edge) => {
      const originalType =
        edge.type ||
        edge.kind ||
        "dependency";

      const type =
        originalType === "calls"
          ? "call"
          : originalType;

      return {
        ...edge,

        type,

        kind: type,

        originalType: type,

        lines: Array.isArray(edge.lines)
          ? edge.lines
          : edge.line != null
            ? [edge.line]
            : [],

        count: edge.count || 1,

        uncertain:
          edge.uncertain ??
          !edge.target
      };
    }
  );

  /* =========================================
     REPOSITORY DIAGNOSTICS
  ========================================= */

  const callEdges = normalizedEdges.filter(
    (edge) => edge.type === "call"
  );

  const resolvedCalls = callEdges.filter(
    (edge) =>
      edge.target &&
      !edge.uncertain
  );

  const unresolvedCalls = callEdges.filter(
    (edge) =>
      !edge.target ||
      edge.uncertain
  );

  const connectedSymbols = new Set();

  resolvedCalls.forEach((edge) => {
    connectedSymbols.add(edge.source);

    connectedSymbols.add(edge.target);
  });

  const totalBranches = nodes.reduce(
    (total, node) =>
      total + (node.branches?.length || 0),

    0
  );

  if (!resolvedCalls.length) {
    warnings.push(
      "No resolved internal function calls were detected. Execution replay may be limited to individual symbols."
    );
  }

  const stats = {
    files: fileEntries.length,

    total_loc: fileEntries.reduce(
      (total, [, source]) =>
        total + source.split("\n").length,

      0
    ),

    modules: nodes.filter(
      (node) => node.kind === "module"
    ).length,

    functions: nodes.filter(
      (node) => node.kind === "function"
    ).length,

    methods: nodes.filter(
      (node) => node.kind === "method"
    ).length,

    edges: normalizedEdges.length,

    call_edges: callEdges.length,

    resolved_call_edges:
      resolvedCalls.length,

    unresolved_calls:
      unresolvedCalls.length,

    connected_symbols:
      connectedSymbols.size,

    control_flow_events:
      totalBranches
  };

  /* DEVELOPMENT CONSOLE */

  if (import.meta.env.DEV) {
    console.groupCollapsed(
      `[TraceVerse Parser] ${name}`
    );

    console.table({
      files: fileEntries.length,

      symbols: nodes.length,

      totalEdges: normalizedEdges.length,

      resolvedCalls: resolvedCalls.length,

      unresolvedCalls: unresolvedCalls.length,

      connectedSymbols: connectedSymbols.size,

      controlFlowEvents: totalBranches
    });

    console.log(
      "Resolved calls:",
      resolvedCalls.slice(0, 30)
    );

    console.log(
      "Unresolved calls:",
      unresolvedCalls.slice(0, 30)
    );

    console.log(
      "Parser warnings:",
      warnings
    );

    console.groupEnd();
  }

  /* =========================================
     RETURN REPOSITORY GRAPH
  ========================================= */

  return {
    project: {
      name,

      language: [...languages].join(", ")
    },

    repository: {
      name,

      language: [...languages].join(", "),

      isMock: false
    },

    files: projectFiles,

    sourceFiles: projectFiles,

    nodes,

    edges: normalizedEdges,

    stats,

    unresolved: unresolvedCalls,

    warnings: [...new Set(warnings)],

    districts: Object.keys(
      projectFiles
    ).map((path) => ({
      id: path,

      name: path,

      path
    })),

    workflows: []
  };
}

/* =========================================
   SINGLE SOURCE FILE PARSING
========================================= */

export const parseSourceToGraph = (
  file,
  content
) =>
  parseProject(file, {
    [file]: content
  });

/* =========================================
   OPTIONAL LEGACY BACKEND INTEGRATION
========================================= */

export async function tryBackend(
  api,
  options
) {
  if (!api) {
    return null;
  }

  try {
    const response = await fetch(
      api.replace(/\/$/, "") +
        "/api/analyze",

      {
        method: "POST",

        signal: AbortSignal.timeout(6000),

        ...options
      }
    );

    if (response.ok) {
      const graph = await response.json();

      if (
        graph.project &&
        graph.files &&
        Array.isArray(graph.nodes) &&
        Array.isArray(graph.edges)
      ) {
        return graph;
      }
    }
  } catch (error) {
    if (import.meta.env.DEV) {
      console.warn(
        "[TraceVerse] Backend unavailable. Using local parser.",

        error.message
      );
    }
  }

  return null;
}

/* =========================================
   FILE / FOLDER / ZIP INGESTION
========================================= */

export async function mergeBackendOrLocalGraph(
  input,

  api,

  onProgress = () => {}
) {
  const list = input?.name
    ? [input]
    : Array.from(input || []);

  if (!list.length) {
    throw Error(
      "Select a file or folder."
    );
  }

  /* TRY OPTIONAL BACKEND */

  if (api) {
    const body = new FormData();

    list.forEach((file) => {
      body.append(
        list.length === 1
          ? "file"
          : "files",

        file,

        file.webkitRelativePath ||
          file.name
      );
    });

    const backend = await tryBackend(
      api,
      { body }
    );

    if (backend) {
      return backend;
    }
  }

  /* LOCAL FILE STORAGE */

  const files = Object.create(null);

  const name =
    list[0].webkitRelativePath?.split("/")[0] ||
    list[0].name;

  /* =========================================
     ZIP ARCHIVE INGESTION
  ========================================= */

  if (
    list.length === 1 &&
    /\.zip$/i.test(name)
  ) {
    onProgress("Opening repository archive...");

    const zip = await JSZip.loadAsync(
      await list[0].arrayBuffer()
    );

    let bytes = 0;

    let count = 0;

    for (
      const entry of Object.values(zip.files)
    ) {
      if (
        entry.dir ||
        !supportedPath(entry.name)
      ) {
        continue;
      }

      bytes +=
        entry._data?.uncompressedSize || 0;

      count++;

      if (
        bytes > 32 * 1024 * 1024 ||
        count > 1000
      ) {
        throw Error(
          "Archive exceeds the browser limit of 1,000 source files or 32 MB. Choose a smaller repository."
        );
      }

      onProgress(
        "Reading " + entry.name
      );

      const text = await entry.async("string");

      if (
        !text.trim() ||
        /[\0\ufffd]/.test(text)
      ) {
        continue;
      }

      files[normalize(entry.name)] = text;
    }
  } else {
    /* =========================================
       SINGLE FILE / FOLDER INGESTION
    ========================================= */

    for (const file of list) {
      const path = normalize(
        file.webkitRelativePath ||
        file.name
      );

      if (!supportedPath(path)) {
        continue;
      }

      onProgress(
        "Reading " + path
      );

      const text = await file.text();

      if (
        !text.trim() ||
        /[\0\ufffd]/.test(text)
      ) {
        if (list.length === 1) {
          throw Error(
            "Choose a nonempty text source file."
          );
        }

        continue;
      }

      files[path] = text;
    }
  }

  onProgress(
    "Analyzing repository functions and dependencies..."
  );

  const graph = parseProject(
    name,
    files
  );

  onProgress(
    "Repository analysis completed."
  );

  return graph;
}