import {isCallable} from "./symbols";

export const cardWidth = 198, cardHeight = 92;
const gapX = 56, gapY = 52;

function semanticRole(node, incoming) {
  if (node.nodeType === "database") return "database";
  if (["api","external"].includes(node.nodeType)) return "api";
  if (isCallable(node) && !incoming.size) return "entrypoint";
  return node.kind || "symbol";
}

// Condense strongly connected components before propagating longest paths.
// Both DFS passes use explicit stacks so deep repositories need no recursion.
export function layerGraph(nodes, edges) {
  const positions = new Map(nodes.map(n=>[n.id,{
    node:n, incoming:new Set(), outgoing:new Set()
  }]));
  for (const {source,target,uncertain} of edges) {
    if (uncertain || !positions.has(source) || !positions.has(target)) continue;
    positions.get(source).outgoing.add(target);
    positions.get(target).incoming.add(source);
  }
  const seen = new Set(), order = [], components = [];
  for (const root of positions.values()) {
    root.role = semanticRole(root.node, root.incoming);
    if (seen.has(root)) continue;
    const stack = [[root,false]];
    while (stack.length) {
      const [item,done] = stack.pop();
      if (done) { order.push(item); continue; }
      if (seen.has(item)) continue;
      seen.add(item);
      stack.push([item,true]);
      for (const id of item.outgoing) stack.push([positions.get(id),false]);
    }
  }
  for (const root of order.reverse()) {
    if (root.component) continue;
    const component = {rank:0, members:[]};
    components.push(component);
    const stack = [root];
    while (stack.length) {
      const item = stack.pop();
      if (item.component) continue;
      item.component = component;
      component.members.push(item);
      for (const id of item.incoming) stack.push(positions.get(id));
    }
  }
  let last = -1;
  for (const component of components) {
    for (const member of component.members) {
      for (const id of member.outgoing) {
        const child = positions.get(id).component;
        if (child !== component) child.rank = Math.max(child.rank,component.rank+1);
      }
    }
    component.sink = component.members.every(m=>!m.outgoing.size && ["database","api"].includes(m.role));
    if (!component.sink) last = Math.max(last,component.rank);
  }
  const tiers = [], isolated = [];
  let rows = 1;
  for (const item of positions.values()) {
    item.rank = item.component.sink ? last+1 : item.component.rank;
    delete item.component;
    if (positions.size > 12 && !item.incoming.size && !item.outgoing.size) {
      isolated.push(item);
      continue;
    }
    const tier = tiers[item.rank] ??= [];
    rows = Math.max(rows,tier.push(item));
  }
  const labels = tiers.map((tier,rank)=>{
    for (const item of tier) {
      const parents = [...item.incoming].map(id=>positions.get(id)).filter(p=>p.rank<rank);
      item.center = parents.reduce((sum,p)=>sum+p.y,0)/Math.max(1,parents.length);
    }
    tier.sort((a,b)=>a.center-b.center || (a.node.file||"").localeCompare(b.node.file||""));
    const x = 26+rank*(cardWidth+gapX);
    tier.forEach((item,i)=>{
      item.x=x;
      item.y=58+(i+Math.min(1,(rows-tier.length)/2))*(cardHeight+gapY);
    });
    const sinks = tier.every(p=>["database","api"].includes(p.role));
    return {x,title:sinks?"External":rank===0?"Entry":"Layer "+(rank+1)};
  });
  const columns = Math.max(1,tiers.length,Math.min(4,isolated.length));
  if (isolated.length) {
    const start = tiers.length ? rows*(cardHeight+gapY)+26 : 0;
    labels.push({x:26,y:start+8,title:"No resolved connections"});
    isolated.forEach((item,i)=>{
      item.x=26+(i%columns)*(cardWidth+gapX);
      item.y=start+58+Math.floor(i/columns)*(cardHeight+gapY);
    });
    rows=(tiers.length?rows:0)+Math.ceil(isolated.length/columns)+1;
  }
  return {positions,labels,width:columns*(cardWidth+gapX),height:rows*(cardHeight+gapY)+40};
}
