// TRACEVERSE - UNIFIED GRAPH DATA ADAPTER

function normalizeEdgeType(type) {
  const types = {
    calls: "call",
    imports: "import",
    inherits: "inheritance",
    contains: "contains"
  };

  return types[type] || type || "dependency";
}

function getSourceMapping(files) {
  if (!files || Array.isArray(files)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(files).filter(
      ([, content]) => typeof content === "string"
    )
  );
}

export function normalizeGraph(rawGraph) {
  if (!rawGraph || typeof rawGraph !== "object") {
    throw new Error("Invalid graph data");
  }

  if (!Array.isArray(rawGraph.nodes)) {
    throw new Error("Graph nodes are missing");
  }

  if (!Array.isArray(rawGraph.edges)) {
    throw new Error("Graph edges are missing");
  }

  // Repository information

  const language =
    rawGraph.project?.language ||
    rawGraph.repository?.language ||
    Object.keys(rawGraph.stats?.languages || {})[0] ||
    rawGraph.nodes.find((node) => node.language)?.language ||
    "Unknown";

  const repository = {
    name:
      rawGraph.repo_name ||
      rawGraph.project?.name ||
      "Repository",

    language,

    isMock: false,

    ...rawGraph.repository
  };

  // Normalize repository nodes

  const nodes = rawGraph.nodes.map((node) => {
    if (node.id == null) {
      throw new Error("Graph node is missing an ID");
    }

    const file = String(
      node.file || node.path || ""
    ).replace(/\\/g, "/");

    const type =
      node.type || node.kind || "module";

    const loc = Math.max(
      0,
      Number(
        node.loc ??
        node.metrics?.loc ??
        node.linesOfCode
      ) || 0
    );

    const complexity = Math.max(
      0,
      Number(
        node.complexity ??
        node.metrics?.complexity
      ) || 0
    );

    return {
      ...node,

      id: String(node.id),

      label: String(
        node.label ||
        node.name ||
        file.split("/").pop() ||
        node.id
      ),

      name:
        node.name ||
        node.label ||
        String(node.id),

      type,

      kind: node.kind || type,

      file,

      folder:
        node.folder ||
        file.split("/").slice(0, -1).join("/") ||
        "root",

      loc,

      complexity,

      metrics: {
        ...node.metrics,
        loc,
        complexity
      },

      start_line: node.start_line ?? null,

      end_line: node.end_line ?? null,

      parent: node.parent ?? null,

      signature: node.signature ?? null,

      description:
        node.description ||
        node.docstring ||
        node.signature ||
        "Repository source symbol",

      sourceCode:
        node.sourceCode ??
        node.code ??
        null,

      branches: Array.isArray(node.branches)
        ? node.branches
        : [],

      tags: Array.isArray(node.tags)
        ? node.tags
        : []
    };
  });

  // Validate unique node IDs

  const nodeIds = new Set(
    nodes.map((node) => node.id)
  );

  if (nodeIds.size !== nodes.length) {
    throw new Error("Duplicate graph node IDs");
  }

  // Normalize repository edges

  const edges = rawGraph.edges
    .filter(
      (edge) =>
        edge.source != null &&
        edge.target != null
    )
    .map((edge, index) => {
      const originalType =
        edge.originalType ||
        edge.type ||
        edge.kind ||
        "dependency";

      const type = normalizeEdgeType(
        edge.type || edge.kind || originalType
      );

      return {
        ...edge,

        id: String(
          edge.id ?? `edge_${index}`
        ),

        source: String(edge.source),

        target: String(edge.target),

        originalType,

        type,

        kind: normalizeEdgeType(
          edge.kind || type
        ),

        line: edge.line ?? null,

        lines: Array.isArray(edge.lines)
          ? edge.lines
          : edge.line != null
            ? [edge.line]
            : [],

        count: edge.count ?? 1,

        uncertain: edge.uncertain ?? false,

        confidence: edge.confidence ?? 1,

        reason: edge.reason ?? null
      };
    })
    .filter(
      (edge) =>
        nodeIds.has(edge.source) &&
        nodeIds.has(edge.target)
    );

  // Preserve backend file metadata

  const fileMetadata = Array.isArray(rawGraph.files)
    ? rawGraph.files
    : rawGraph.fileMetadata || [];

  // Source code mapping for Monaco Editor

  const sourceFiles = {
    ...getSourceMapping(rawGraph.files),
    ...getSourceMapping(rawGraph.sourceFiles)
  };

  // Generate districts when not provided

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

  const districts = Array.isArray(rawGraph.districts)
    ? rawGraph.districts
    : filePaths.map((path) => ({
        id: path,
        name: path,
        path
      }));

  // Return unified graph

  return {
    ...rawGraph,

    schema_version:
      rawGraph.schema_version || "1.0",

    repo_id:
      rawGraph.repo_id ?? null,

    repo_name:
      rawGraph.repo_name || repository.name,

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

    workflows: rawGraph.workflows || [],

    unresolved: rawGraph.unresolved || [],

    warnings: rawGraph.warnings || []
  };
}

// Extract source files for Monaco Editor

export function extractSourceFiles(graph) {
  const sourceFiles = {
    ...getSourceMapping(graph.files),
    ...getSourceMapping(graph.sourceFiles)
  };

  graph.nodes.forEach((node) => {
    if (
      node.file &&
      typeof node.sourceCode === "string" &&
      !Object.prototype.hasOwnProperty.call(
        sourceFiles,
        node.file
      )
    ) {
      // Avoid treating a function snippet as an entire file.

      if (
        node.type === "module" ||
        node.kind === "module"
      ) {
        sourceFiles[node.file] = node.sourceCode;
      }
    }
  });

  return sourceFiles;
}