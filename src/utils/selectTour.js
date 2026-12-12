import { isCallable } from "./symbols";

export function selectTour(graph, issues) {
  const callable = graph.nodes.filter(isCallable);
  const entry = callable.find(n => n.label.toLowerCase() === "submit")
    || callable.find(n => n.route || n.is_entrypoint || n.entrypoint || n.decorators?.some(d => /\.(get|post|put|patch|delete|route)\b/i.test(String(d))))
    || callable[0];
  const callers = new Map(callable.map(n => [n.id, new Set()]));
  const outgoing = new Map();
  for (const {source,target,uncertain} of graph.edges) {
    if (!target || uncertain || source === target) continue;
    callers.get(target)?.add(source);
    outgoing.set(source, (outgoing.get(source)||0)+1);
  }
  const impact = callable.reduce((best,n) => {
    const delta = callers.get(n.id).size - callers.get(best.id).size;
    return delta > 0 || (delta === 0 && (outgoing.get(n.id)||0) > (outgoing.get(best.id)||0)) ? n : best;
  }, entry);
  const finding = issues.find(i => i.type === "Error") || issues[0];
  const sameFile = graph.nodes.filter(n => !n.nodeType && n.file === finding?.file);
  const risk = sameFile.filter(n => n.start_line <= finding.line && n.end_line >= finding.line)
    .sort((a,b) => a.end_line-a.start_line-(b.end_line-b.start_line))[0] || sameFile[0];
  return {entry, impact, finding, risk};
}
