// TRACEVERSE - GRAPH DATA ADAPTER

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

  const nodes = rawGraph.nodes.map((node) => {
    if (node.id == null) {
      throw new Error("Graph node is missing an ID");
    }

    const file = String(node.file || node.path || "");

    return {
      ...node,

      id: String(node.id),

      label: String(
        node.label ||
        node.name ||
        file.split("/").pop() ||
        node.id
      ),

      type: node.type || "module",

      file,

      folder:
        node.folder ||
        file.split("/").slice(0, -1).join("/") ||
        "root",

      loc: Math.max(
        0,
        Number(node.loc ?? node.linesOfCode) || 0
      ),

      complexity: Math.max(
        0,
        Number(node.complexity) || 0
      ),

      description:
        node.description || "Repository source module",

      sourceCode:
        node.sourceCode ?? node.code ?? null
    };
  });

  const nodeIds = new Set(
    nodes.map((node) => node.id)
  );

  if (nodeIds.size !== nodes.length) {
    throw new Error("Duplicate graph node IDs");
  }

  const edges = rawGraph.edges
    .map((edge, index) => ({
      ...edge,

      id: String(edge.id ?? `edge_${index}`),

      source: String(edge.source),

      target: String(edge.target),

      type: edge.type || "dependency"
    }))
    .filter(
      (edge) =>
        nodeIds.has(edge.source) &&
        nodeIds.has(edge.target)
    );

  return {
    repository: {
      name: "Repository",
      language: "Unknown",
      isMock: false,
      ...rawGraph.repository
    },

    nodes,

    edges,

    sourceFiles: rawGraph.sourceFiles || {}
  };
}

// Extract source files for Monaco Editor

export function extractSourceFiles(graph) {
  const sourceFiles = {
    ...graph.sourceFiles
  };

  graph.nodes.forEach((node) => {
    if (
      node.file &&
      typeof node.sourceCode === "string"
    ) {
      sourceFiles[node.file] = node.sourceCode;
    }
  });

  return sourceFiles;
}