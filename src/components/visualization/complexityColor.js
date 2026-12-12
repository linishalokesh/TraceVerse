export function getComplexityColor(complexity) {
  if (complexity <= 5) return "#22c55e";
  if (complexity <= 10) return "#f59e0b";
  return "#ef4444";
}
