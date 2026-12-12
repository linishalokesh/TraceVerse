// TraceVerse Graph Analysis Engine

export function traverseGraph(
  edges,
  startId,
  reverse = false
) {
  const visited = new Set([startId]);

  const queue = [
    {
      id: startId,
      depth: 0,
      path: [startId]
    }
  ];

  const results = [];

  while (queue.length > 0) {
    const current = queue.shift();

    edges.forEach((edge) => {
      const source = reverse
        ? edge.target
        : edge.source;

      const target = reverse
        ? edge.source
        : edge.target;

      if (
        source === current.id &&
        !visited.has(target)
      ) {
        visited.add(target);

        const next = {
          id: target,
          depth: current.depth + 1,
          path: [...current.path, target]
        };

        results.push(next);
        queue.push(next);
      }
    });
  }

  return results;
}


// Calculate potential change impact
export function analyzeImpact(graph, selectedId) {
  const selectedNode = graph.nodes.find(
    (node) => node.id === selectedId
  );

  if (!selectedNode) return null;

  // Modules that depend on the selected module
  const upstream = traverseGraph(
    graph.edges,
    selectedId,
    true
  );

  // Modules used by the selected module
  const downstream = traverseGraph(
    graph.edges,
    selectedId,
    false
  );

  const directImpact = upstream.filter(
    (node) => node.depth === 1
  );

  const indirectImpact = upstream.filter(
    (node) => node.depth > 1
  );

  const affectedIds = upstream.map(
    (node) => node.id
  );

  const affectedNodes = graph.nodes.filter(
    (node) => affectedIds.includes(node.id)
  );

  const unaffectedNodes = graph.nodes.filter(
    (node) =>
      node.id !== selectedId &&
      !affectedIds.includes(node.id)
  );

  const totalAffectedLOC = affectedNodes.reduce(
    (sum, node) => sum + (node.loc || 0),
    0
  );

  const maxDepth = Math.max(
    0,
    ...upstream.map((node) => node.depth)
  );

  const impactPercentage = Math.round(
    (affectedNodes.length /
      Math.max(graph.nodes.length - 1, 1)) *
      100
  );

  const highComplexityModules =
    affectedNodes.filter(
      (node) => node.complexity > 10
    ).length;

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
    totalAffectedLOC,
    maxDepth,
    impactPercentage,
    highComplexityModules,
    riskLevel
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
export function generateImpactTimeline(analysis) {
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