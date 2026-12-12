import { useMemo, useState } from "react";
import { ArrowUpRight, GitFork } from "lucide-react";
import { useGraph } from "../context/GraphContext";
import { analyzeImpact } from "../utils/impactAnalyzer";

export default function ImpactAnalysis() {
  const {graphData:g,navigateToLocation}=useGraph();
  const [target,select]=useState(""),[query,search]=useState(""),[depth,setDepth]=useState(3),[direction,setDirection]=useState("both"),[focused,focus]=useState("");
  const selected=g.nodes.find(n=>n.id===target)||g.nodes[0];
  const byId=useMemo(()=>new Map(g.nodes.map(n=>[n.id,n])),[g]);
  const result=useMemo(()=>analyzeImpact(g,selected?.id),[g,selected?.id]);
  const paths=useMemo(()=>{
    const edges=g.edges.filter(e=>!e.uncertain&&byId.has(e.source)&&byId.has(e.target));
    function walk(reverse){const adjacency=new Map();for(const e of edges){const a=reverse?e.target:e.source,b=reverse?e.source:e.target;if(!adjacency.has(a))adjacency.set(a,[]);adjacency.get(a).push(b);}
      const found=new Map(),seen=new Set([selected?.id]),queue=[[selected?.id]];for(let i=0;i<queue.length;i++){const p=queue[i];if(p.length>depth)continue;for(const id of adjacency.get(p.at(-1))||[]){if(seen.has(id))continue;seen.add(id);const next=[...p,id];found.set(id,next);queue.push(next);}}return found;}
    return {upstream:walk(true),downstream:walk(false)};
  },[g,byId,selected?.id,depth]);
  const visible=direction==="both"?["upstream","downstream"]:[direction];
  const affected=new Set(visible.flatMap(k=>[...paths[k].keys()]));
  const files=new Set([...affected].map(id=>byId.get(id)?.file));
  const jump=n=>navigateToLocation(n.file,n.start_line,n.id);
  const matches=g.nodes.filter(n=>(n.label+" "+n.file).toLowerCase().includes(query.toLowerCase()));
  const active=byId.get(focused), activePath=visible.map(k=>paths[k].get(focused)).find(Boolean);
  const style={background:"var(--surface)",border:"1px solid var(--line)",color:"var(--ink)",padding:"8px 10px",borderRadius:4};
  return <section className="studio-page impact-page">
    <header><small>{g.project.name} / STATIC ANALYSIS</small><h1>Impact Analysis</h1><p>Explore the potential blast radius of a change. Only resolved static dependencies are included.</p></header>
    <div className="impact-toolbar" style={{flexWrap:"wrap"}}>
      <label>Find symbol <input style={style} value={query} onChange={e=>search(e.target.value)} placeholder="Function or file path"/></label>
      <label>Analyze <select value={matches.some(n=>n.id===selected?.id)?selected.id:""} onChange={e=>{select(e.target.value);focus("");}}><option value="" disabled>Choose a symbol</option>{matches.map(n=><option key={n.id} value={n.id}>{n.label} ┬╖ {n.file}</option>)}</select></label>
      <span className="impact-risk" data-risk={String(result.risk).toLowerCase()}>{result.risk} ┬╖ full graph heuristic</span>
    </div>
    <div className="studio-tabs" style={{alignItems:"center",flexWrap:"wrap"}}>
      {["both","upstream","downstream"].map(k=><button key={k} aria-pressed={direction===k} onClick={()=>{setDirection(k);focus("");}}>{k==="both"?"Both directions":k==="upstream"?"Callers":"Dependencies"}</button>)}
      <label style={{display:"flex",alignItems:"center",gap:8}}>Depth <input type="range" min="1" max="10" value={depth} onChange={e=>{setDepth(Number(e.target.value));focus("");}}/> {depth} hops</label>
    </div>
    <div className="impact-flow"><div><strong>{affected.size}</strong><span>Reachable symbols</span></div><div className="impact-target"><GitFork size={18}/><strong>{selected?.label||"No symbol"}</strong><span>{selected?.file||"Import source code"}</span></div><div><strong>{files.size}</strong><span>Affected files</span></div></div>
    <div className="impact-table">
      <div className="impact-table-title"><h2>Dependency layers</h2><span>Select a symbol to inspect its path</span></div>
      {visible.map(k=><div className="impact-group" key={k}><h3>{k==="upstream"?"Upstream callers":"Downstream dependencies"} <span>{paths[k].size}</span></h3>
      {!paths[k].size&&<p>No resolved connections within this depth.</p>}
      {Array.from({length:depth},(_,i)=>i+1).map(h=>{const entries=[...paths[k]].filter(([,p])=>p.length===h+1);return entries.length>0&&<div key={h}><small style={{display:"block",padding:"10px 0",color:"var(--accent)"}}>HOP {h} ┬╖ {entries.length} symbols</small>{entries.map(([id])=>{const n=byId.get(id);return <button className="impact-entry" aria-pressed={focused===id} style={focused===id?{background:"var(--raised)",borderLeft:"2px solid var(--accent)"}:undefined} key={id} onClick={()=>focus(id)}><span>{n.label}</span><small>{n.file}:{n.start_line}</small><ArrowUpRight size={15}/></button>;})}</div>;})}</div>)}
    </div>
    {active&&activePath&&<div className="impact-table" style={{padding:16}}><h2>Shortest resolved path</h2><p style={{color:"var(--muted)"}}>Arrows indicate call direction. Click any symbol to open its source.</p><div style={{display:"flex",flexWrap:"wrap",gap:8,alignItems:"center"}}>{(paths.upstream.get(focused)===activePath?[...activePath].reverse():activePath).map((id,i)=><span key={id} style={{display:"inline-flex",gap:8,alignItems:"center"}}>{i>0&&"ΓåÆ"}<button style={style} onClick={()=>jump(byId.get(id))}>{byId.get(id)?.label}</button></span>)}</div><button style={{...style,marginTop:12}} onClick={()=>jump(active)}>Inspect {active.label} in Code Explorer Γåù</button></div>}
    <p style={{color:"var(--muted)",fontSize:12}}>Static reachability is not proof of a runtime failure. Unresolved calls and dynamic dispatch may hide additional dependencies.</p>
  </section>;
}
