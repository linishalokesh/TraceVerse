// TRACEVERSE - GRAPH IMPACT ANALYSIS ENGINE

// Identify resolved call dependencies

function isImpactEdge(edge) {
  const type =
    edge.originalType ||
    edge.type ||
    edge.kind;

  return (
    !edge.uncertain &&
    ["call", "calls"].includes(type) &&
    edge.source != null &&
    edge.target != null
  );
}


// Breadth-first graph traversal

export function traverseGraph(
  edges,
  startId,
  reverse = false
) {
  const visited = new Set([startId]);

  const adjacency = new Map();

  // Build dependency adjacency list

  edges
    .filter(isImpactEdge)
    .forEach((edge) => {
      const source = reverse
        ? edge.target
        : edge.source;

      const target = reverse
        ? edge.source
        : edge.target;

      if (!adjacency.has(source)) {
        adjacency.set(source, []);
      }

      adjacency.get(source).push(target);
    });

  const queue = [
    {
      id: startId,
      depth: 0,
      path: [startId]
    }
  ];

  const results = [];

  let index = 0;

  // BFS traversal

  while (index < queue.length) {
    const current = queue[index++];

    const neighbours =
      adjacency.get(current.id) || [];

    neighbours.forEach((target) => {
      if (visited.has(target)) {
        return;
      }

      visited.add(target);

      const next = {
        id: target,

        depth: current.depth + 1,

        path: [...current.path, target]
      };

      results.push(next);

      queue.push(next);
    });
  }

  return results;
}


// Calculate potential change impact

export function analyzeImpact(
  graph,
  selectedId
) {
  if (!graph?.nodes || !graph?.edges) {
    return null;
  }

  const selectedNode = graph.nodes.find(
    (node) => node.id === selectedId
  );

  if (!selectedNode) return null;

  const nodeIds = new Set(
    graph.nodes.map((node) => node.id)
  );

  // Exclude uncertain and structural relationships

  const dependencyEdges = graph.edges.filter(
    (edge) =>
      isImpactEdge(edge) &&
      nodeIds.has(edge.source) &&
      nodeIds.has(edge.target)
  );

  // Upstream: callers affected by the selected symbol

  const upstream = traverseGraph(
    dependencyEdges,
    selectedId,
    true
  );

  // Downstream: dependencies used by selected symbol

  const downstream = traverseGraph(
    dependencyEdges,
    selectedId,
    false
  );

  // Direct and indirect impact

  const directImpact = upstream.filter(
    (node) => node.depth === 1
  );

  const indirectImpact = upstream.filter(
    (node) => node.depth > 1
  );

  const affectedIds = upstream.map(
    (node) => node.id
  );

  const affectedSet = new Set(affectedIds);

  const affectedNodes = graph.nodes.filter(
    (node) => affectedSet.has(node.id)
  );

  const unaffectedNodes = graph.nodes.filter(
    (node) =>
      node.id !== selectedId &&
      !affectedSet.has(node.id)
  );

  // Identify unique affected files

  const affectedFiles = [
    ...new Set(
      affectedNodes
        .map((node) => node.file)
        .filter(Boolean)
    )
  ];

  // Calculate affected source lines
  // Merge overlapping symbol ranges in the same file

  const rangesByFile = new Map();

  let fallbackLOC = 0;

  affectedNodes.forEach((node) => {
    const start = node.start_line;
    const end = node.end_line;

    if (
      node.file &&
      Number.isInteger(start) &&
      Number.isInteger(end) &&
      start > 0 &&
      end >= start
    ) {
      if (!rangesByFile.has(node.file)) {
        rangesByFile.set(node.file, []);
      }

      rangesByFile.get(node.file).push([
        start,
        end
      ]);

    } else {
      fallbackLOC +=
        Number(
          node.loc ??
          node.metrics?.loc ??
          0
        ) || 0;
    }
  });

  let totalAffectedLOC = fallbackLOC;

  rangesByFile.forEach((ranges) => {
    ranges.sort((a, b) => a[0] - b[0]);

    let [start, end] = ranges[0];

    for (
      let index = 1;
      index < ranges.length;
      index++
    ) {
      const [nextStart, nextEnd] =
        ranges[index];

      if (nextStart <= end + 1) {
        end = Math.max(end, nextEnd);

      } else {
        totalAffectedLOC += end - start + 1;

        start = nextStart;
        end = nextEnd;
      }
    }

    totalAffectedLOC += end - start + 1;
  });

  // Maximum propagation depth

  const maxDepth = upstream.reduce(
    (maximum, node) =>
      Math.max(maximum, node.depth),
    0
  );

  // Calculate exposure across executable symbols

  const eligibleNodes = graph.nodes.filter(
    (node) =>
      ["module", "function", "method", "procedure", "class"]
        .includes(node.type || node.kind)
  );

  const eligibleIds = new Set(
    eligibleNodes.map((node) => node.id)
  );

  const affectedEligibleCount =
    affectedNodes.filter(
      (node) => eligibleIds.has(node.id)
    ).length;

  const denominator = Math.max(
    eligibleNodes.length -
      (eligibleIds.has(selectedId) ? 1 : 0),
    1
  );

  const impactPercentage = Math.min(
    100,

    Math.round(
      (affectedEligibleCount / denominator) * 100
    )
  );

  // High-complexity affected symbols

  const highComplexityModules =
    affectedNodes.filter(
      (node) =>
        Number(
          node.complexity ??
          node.metrics?.complexity ??
          0
        ) > 10
    ).length;

  // Risk classification

  let riskLevel = "LOW";

  if (impactPercentage >= 60) {
    riskLevel = "HIGH";

  } else if (impactPercentage >= 30) {
    riskLevel = "MEDIUM";
  }

  return {
    selectedNode,

    upstream,
    downstream,

    directImpact,
    indirectImpact,

    affectedIds,
    affectedNodes,
    unaffectedNodes,

    affectedFiles,

    totalAffectedFiles: affectedFiles.length,

    totalAffectedLOC,

    maxDepth,

    impactPercentage,

    highComplexityModules,

    riskLevel,

    dependencyEdges,

    analysisType: "static-call-graph"
  };
}


// Determine node impact category

export function getImpactCategory(
  nodeId,
  analysis
) {
  if (!analysis) return "normal";

  if (nodeId === analysis.selectedNode.id) {
    return "selected";
  }

  if (
    analysis.directImpact.some(
      (node) => node.id === nodeId
    )
  ) {
    return "direct";
  }

  if (
    analysis.indirectImpact.some(
      (node) => node.id === nodeId
    )
  ) {
    return "indirect";
  }

  return "unaffected";
}


// Generate impact propagation timeline

export function generateImpactTimeline(
  analysis
) {
  if (!analysis) return [];

  const timeline = [
    {
      depth: 0,

      nodes: [analysis.selectedNode.id],

      description: "Change initiated"
    }
  ];

  for (
    let depth = 1;
    depth <= analysis.maxDepth;
    depth++
  ) {
    const nodes = analysis.upstream
      .filter((node) => node.depth === depth)
      .map((node) => node.id);

    timeline.push({
      depth,

      nodes,

      description:
        depth === 1
          ? "Direct impact detected"
          : `Indirect impact at depth ${depth}`
    });
  }

  return timeline;
}