export function analyzeImpact(graph, id) {
  const edges = graph.edges.filter((e) => e.target && !e.uncertain);
  function traverse(from, to) {
    const seen = new Set([id]),
      queue = [id];
    for (let i = 0; i < queue.length; i++) {
      for (const edge of edges)
        if (edge[from] === queue[i] && !seen.has(edge[to])) {
          seen.add(edge[to]);
          queue.push(edge[to]);
        }
    }
    return queue.slice(1);
  }
  const upstream = traverse("target", "source"),
    downstream = traverse("source", "target"),
    affected = [...new Set([...upstream, ...downstream])];
  return {
    upstream,
    downstream,
    affected,
    risk:
      affected.length === 0
        ? "Isolated"
        : affected.length >= Math.max(3, graph.nodes.length / 2)
          ? "High"
          : "Moderate",
  };
}
