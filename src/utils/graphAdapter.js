// TRACEVERSE - UNIFIED GRAPH DATA ADAPTER

/* =========================================
   NORMALIZE FILE PATH
========================================= */

function normalizePath(path) {
  return String(path || "")
    .replace(/\\/g, "/")
    .replace(/^\.\//, "");
}

/* =========================================
   NORMALIZE EDGE TYPE
========================================= */

function normalizeEdgeType(type) {
  const value = String(type || "")
    .trim()
    .toLowerCase();

  const types = {
    call: "call",
    calls: "call",

    import: "import",
    imports: "import",

    inherit: "inheritance",
    inherits: "inheritance",
    inheritance: "inheritance",

    contains: "contains",
    containment: "contains",

    dependency: "dependency",
    dependencies: "dependency"
  };

  return types[value] || value || "dependency";
}

/* =========================================
   RESOLVE EDGE TYPE
========================================= */

function resolveEdgeType(edge) {
  const candidates = [
    edge.originalType,
    edge.type,
    edge.kind
  ]
    .filter(Boolean)
    .map(normalizeEdgeType);

  const specificType = candidates.find(
    (type) => type !== "dependency"
  );

  return specificType || "dependency";
}

/* =========================================
   NORMALIZE NODE TYPE
========================================= */

function normalizeNodeType(type) {
  const value = String(type || "module")
    .trim()
    .toLowerCase();

  const types = {
    functions: "function",
    methods: "method",
    procedures: "procedure",
    modules: "module",
    classes: "class",
    packages: "package"
  };

  return types[value] || value;
}

/* =========================================
   NORMALIZE BOOLEAN VALUES
========================================= */

function normalizeBoolean(value) {
  if (typeof value === "string") {
    const normalized = value
      .trim()
      .toLowerCase();

    if (
      normalized === "false" ||
      normalized === "0" ||
      normalized === ""
    ) {
      return false;
    }

    if (
      normalized === "true" ||
      normalized === "1"
    ) {
      return true;
    }
  }

  return Boolean(value);
}

/* =========================================
   NORMALIZE NUMERIC VALUES
========================================= */

function normalizeNumber(value, fallback = 0) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return fallback;
  }

  const number = Number(value);

  return Number.isFinite(number)
    ? number
    : fallback;
}

/* =========================================
   NORMALIZE SOURCE LINE
========================================= */

function normalizeLine(value) {
  const line = normalizeNumber(value, 0);

  return line > 0
    ? Math.floor(line)
    : null;
}

/* =========================================
   SOURCE CODE MAPPING
========================================= */

function getSourceMapping(files) {
  if (!files || typeof files !== "object") {
    return {};
  }

  const mapping = {};

  if (Array.isArray(files)) {
    files.forEach((file) => {
      const path = normalizePath(
        file.path || file.file
      );

      const content =
        file.content ??
        file.sourceCode ??
        file.code;

      if (
        path &&
        typeof content === "string"
      ) {
        mapping[path] = content;
      }
    });

    return mapping;
  }

  Object.entries(files).forEach(
    ([path, content]) => {
      const normalizedPath =
        normalizePath(path);

      if (typeof content === "string") {
        mapping[normalizedPath] = content;
      }
    }
  );

  return mapping;
}

/* =========================================
   NORMALIZE BRANCH INFORMATION
========================================= */

function normalizeBranches(branches) {
  if (!Array.isArray(branches)) {
    return [];
  }

  return branches
    .filter(
      (branch) =>
        branch &&
        typeof branch === "object"
    )
    .map((branch) => ({
      ...branch,

      type: String(
        branch.type ||
        branch.kind ||
        "condition"
      ).toLowerCase(),

      line: normalizeLine(
        branch.line ??
        branch.start_line
      ),

      end_line: normalizeLine(
        branch.end_line
      ),

      condition:
        branch.condition ?? null,

      depth: normalizeNumber(
        branch.depth,
        0
      ),

      calls: Array.isArray(branch.calls)
        ? branch.calls
        : []
    }));
}

/* =========================================
   MAIN GRAPH NORMALIZATION
========================================= */

export function normalizeGraph(rawGraph) {
  if (
    !rawGraph ||
    typeof rawGraph !== "object"
  ) {
    throw new Error("Invalid graph data");
  }

  if (!Array.isArray(rawGraph.nodes)) {
    throw new Error("Graph nodes are missing");
  }

  if (!Array.isArray(rawGraph.edges)) {
    throw new Error("Graph edges are missing");
  }

  /* REPOSITORY INFORMATION */

  const language =
    rawGraph.project?.language ||
    rawGraph.repository?.language ||
    Object.keys(
      rawGraph.stats?.languages || {}
    )[0] ||
    rawGraph.nodes.find(
      (node) => node.language
    )?.language ||
    "Unknown";

  const repository = {
    ...rawGraph.repository,

    name:
      rawGraph.repo_name ||
      rawGraph.repository?.name ||
      rawGraph.project?.name ||
      "Repository",

    language,

    isMock: normalizeBoolean(
      rawGraph.repository?.isMock
    )
  };

  /* =========================================
     NORMALIZE REPOSITORY NODES
  ========================================= */

  const nodes = rawGraph.nodes.map((node) => {
    if (node.id == null) {
      throw new Error(
        "Graph node is missing an ID"
      );
    }

    const file = normalizePath(
      node.file || node.path
    );

    const type = normalizeNodeType(
      node.type || node.kind
    );

    const loc = Math.max(
      0,
      normalizeNumber(
        node.loc ??
        node.metrics?.loc ??
        node.linesOfCode,
        0
      )
    );

    const complexity = Math.max(
      0,
      normalizeNumber(
        node.complexity ??
        node.metrics?.complexity,
        0
      )
    );

    const label = String(
      node.label ||
      node.name ||
      file.split("/").pop() ||
      node.id
    );

    return {
      ...node,

      id: String(node.id),

      label,

      name:
        node.name ||
        label,

      type,

      kind: normalizeNodeType(
        node.kind || type
      ),

      file,

      folder: normalizePath(
        node.folder ||
        file.split("/")
          .slice(0, -1)
          .join("/") ||
        "root"
      ),

      language:
        node.language ||
        language,

      loc,

      complexity,

      metrics: {
        ...node.metrics,
        loc,
        complexity
      },

      start_line: normalizeLine(
        node.start_line ??
        node.startLine
      ),

      end_line: normalizeLine(
        node.end_line ??
        node.endLine
      ),

      parent:
        node.parent != null
          ? String(node.parent)
          : null,

      signature:
        node.signature ?? null,

      description:
        node.description ||
        node.docstring ||
        node.signature ||
        "Repository source symbol",

      sourceCode:
        node.sourceCode ??
        node.code ??
        null,

      branches: normalizeBranches(
        node.branches
      ),

      tags: Array.isArray(node.tags)
        ? node.tags
        : []
    };
  });

  /* VALIDATE UNIQUE NODE IDS */

  const nodeIds = new Set(
    nodes.map((node) => node.id)
  );

  if (nodeIds.size !== nodes.length) {
    throw new Error(
      "Duplicate graph node IDs"
    );
  }

  /* =========================================
     NORMALIZE REPOSITORY EDGES
  ========================================= */

  const edges = [];

  const discardedEdges = [];

  const usedEdgeIds = new Set();

  rawGraph.edges.forEach((edge, index) => {
    const type = resolveEdgeType(edge);

    /* VALIDATE EDGE ENDPOINTS */

    if (
      edge.source == null ||
      edge.target == null
    ) {
      discardedEdges.push({
        ...edge,

        normalizedType: type,

        discardReason:
          "Missing source or target"
      });

      return;
    }

    const source = String(edge.source);

    const target = String(edge.target);

    if (
      !nodeIds.has(source) ||
      !nodeIds.has(target)
    ) {
      discardedEdges.push({
        ...edge,

        normalizedType: type,

        discardReason:
          "Source or target node not found"
      });

      return;
    }

    /* ENSURE UNIQUE EDGE IDS */

    let id = String(
      edge.id ?? `edge_${index}`
    );

    const baseId = id;

    let suffix = 1;

    while (usedEdgeIds.has(id)) {
      id = `${baseId}_${suffix++}`;
    }

    usedEdgeIds.add(id);

    /* NORMALIZE SOURCE LINES */

    const lines = Array.isArray(edge.lines)
      ? edge.lines
          .map(normalizeLine)
          .filter((line) => line !== null)
      : [];

    const line = normalizeLine(
      edge.line
    );

    if (line !== null) {
      lines.push(line);
    }

    const normalizedLines = [
      ...new Set(lines)
    ].sort((a, b) => a - b);

    /* NORMALIZE CONFIDENCE */

    const confidence = Math.min(
      1,
      Math.max(
        0,
        normalizeNumber(
          edge.confidence,
          1
        )
      )
    );

    /* PRESERVE UNCERTAIN RELATIONSHIPS */

    const uncertain = normalizeBoolean(
      edge.uncertain
    );

    /* ADD NORMALIZED EDGE */

    edges.push({
      ...edge,

      id,

      source,

      target,

      originalType: type,

      rawType:
        edge.rawType ??
        edge.originalType ??
        edge.type ??
        edge.kind ??
        null,

      type,

      kind: type,

      line:
        line ??
        normalizedLines[0] ??
        null,

      lines: normalizedLines,

      count: Math.max(
        1,
        normalizeNumber(
          edge.count,
          normalizedLines.length || 1
        )
      ),

      uncertain,

      confidence,

      reason:
        edge.reason ?? null
    });
  });

  /* =========================================
     PRESERVE BACKEND FILE METADATA
  ========================================= */

  const rawFileMetadata = Array.isArray(
    rawGraph.files
  )
    ? rawGraph.files
    : Array.isArray(rawGraph.fileMetadata)
      ? rawGraph.fileMetadata
      : [];

  const fileMetadata = rawFileMetadata.map(
    (file) => ({
      ...file,

      path: normalizePath(
        file.path || file.file
      )
    })
  );

  /* =========================================
     SOURCE CODE MAPPING
  ========================================= */

  const sourceFiles = {
    ...getSourceMapping(rawGraph.files),

    ...getSourceMapping(
      rawGraph.sourceFiles
    )
  };

  /* =========================================
     GENERATE FILE DISTRICTS
  ========================================= */

  const filePaths = [
    ...new Set([
      ...fileMetadata
        .map((file) => file.path)
        .filter(Boolean),

      ...Object.keys(sourceFiles),

      ...nodes
        .map((node) => node.file)
        .filter(Boolean)
    ])
  ];

  const districts = Array.isArray(
    rawGraph.districts
  )
    ? rawGraph.districts
    : filePaths.map((path) => ({
        id: path,

        name: path,

        path
      }));

  /* =========================================
     GRAPH DIAGNOSTICS
  ========================================= */

  const rawCallEdges =
    rawGraph.edges.filter(
      (edge) =>
        resolveEdgeType(edge) === "call"
    );

  const callEdges = edges.filter(
    (edge) => edge.type === "call"
  );

  const resolvedCallEdges =
    callEdges.filter(
      (edge) => !edge.uncertain
    );

  const uncertainCallEdges =
    callEdges.filter(
      (edge) => edge.uncertain
    );

  const discardedCallEdges =
    discardedEdges.filter(
      (edge) =>
        edge.normalizedType === "call"
    );

  const executableSymbols =
    nodes.filter(
      (node) =>
        !node.nodeType &&
        node.file &&
        [
          "function",
          "method",
          "procedure",
          "module"
        ].includes(node.type)
    );

  const connectedSymbols = new Set();

  resolvedCallEdges.forEach((edge) => {
    connectedSymbols.add(edge.source);

    connectedSymbols.add(edge.target);
  });

  const diagnostics = {
    rawNodes: rawGraph.nodes.length,

    normalizedNodes: nodes.length,

    rawEdges: rawGraph.edges.length,

    normalizedEdges: edges.length,

    rawCallEdges: rawCallEdges.length,

    totalCallEdges: callEdges.length,

    resolvedCallEdges:
      resolvedCallEdges.length,

    uncertainCallEdges:
      uncertainCallEdges.length,

    discardedEdges:
      discardedEdges.length,

    discardedCallEdges:
      discardedCallEdges.length,

    executableSymbols:
      executableSymbols.length,

    connectedSymbols:
      connectedSymbols.size,

    sourceFiles:
      Object.keys(sourceFiles).length
  };

  /* =========================================
     GRAPH WARNINGS
  ========================================= */

  const warnings = Array.isArray(
    rawGraph.warnings
  )
    ? [...rawGraph.warnings]
    : [];

  function addWarning(message) {
    if (!warnings.includes(message)) {
      warnings.push(message);
    }
  }

  if (discardedEdges.length > 0) {
    addWarning(
      `${discardedEdges.length} graph edges were excluded because their endpoints could not be resolved.`
    );
  }

  if (uncertainCallEdges.length > 0) {
    addWarning(
      `${uncertainCallEdges.length} uncertain call relationships are excluded from execution replay.`
    );
  }

  if (
    executableSymbols.length > 0 &&
    resolvedCallEdges.length === 0
  ) {
    addWarning(
      "No resolved function calls were detected. Live Replay may be limited to individual symbols."
    );
  }

  /* =========================================
     DEVELOPMENT DEBUG OUTPUT
  ========================================= */

  if (import.meta.env.DEV) {
    console.groupCollapsed(
      `[TraceVerse] Graph diagnostics: ${repository.name}`
    );

    console.table(diagnostics);

    console.log(
      "Resolved call relationships:",
      resolvedCallEdges.slice(0, 20)
    );

    console.log(
      "Uncertain call relationships:",
      uncertainCallEdges.slice(0, 20)
    );

    console.log(
      "Discarded relationships:",
      discardedEdges.slice(0, 20)
    );

    console.log(
      "Executable symbols:",
      executableSymbols.slice(0, 20)
    );

    console.groupEnd();
  }

  /* =========================================
     RETURN UNIFIED GRAPH
  ========================================= */

  return {
    ...rawGraph,

    schema_version:
      rawGraph.schema_version || "1.0",

    repo_id:
      rawGraph.repo_id ?? null,

    repo_name:
      rawGraph.repo_name ||
      repository.name,

    repository,

    project: {
      ...rawGraph.project,

      name: repository.name,

      language: repository.language
    },

    nodes,

    edges,

    files: sourceFiles,

    fileMetadata,

    sourceFiles,

    districts,

    stats: rawGraph.stats || {},

    workflows: Array.isArray(
      rawGraph.workflows
    )
      ? rawGraph.workflows
      : [],

    unresolved: Array.isArray(
      rawGraph.unresolved
    )
      ? rawGraph.unresolved
      : [],

    warnings,

    diagnostics,

    discardedEdges
  };
}

/* =========================================
   EXTRACT SOURCE FILES FOR MONACO EDITOR
========================================= */

export function extractSourceFiles(graph) {
  if (!graph) {
    return {};
  }

  const sourceFiles = {
    ...getSourceMapping(graph.files),

    ...getSourceMapping(
      graph.sourceFiles
    )
  };

  const nodes = Array.isArray(graph.nodes)
    ? graph.nodes
    : [];

  nodes.forEach((node) => {
    const file = normalizePath(
      node.file
    );

    if (
      file &&
      typeof node.sourceCode === "string" &&
      !Object.prototype.hasOwnProperty.call(
        sourceFiles,
        file
      )
    ) {
      // Do not treat individual function
      // snippets as complete source files.

      if (
        node.type === "module" ||
        node.kind === "module"
      ) {
        sourceFiles[file] =
          node.sourceCode;
      }
    }
  });

  return sourceFiles;
}