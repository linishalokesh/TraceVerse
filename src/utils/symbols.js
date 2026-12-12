const callableKinds = new Set(["function", "method", "procedure"]);

export function isCallable(node) {
  return !node.nodeType && callableKinds.has(node.kind ?? node.type);
}
