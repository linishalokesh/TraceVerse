import { isCallable } from "../utils/symbols";
import { useState, useMemo } from "react";
import { useGraph } from "../context/useGraph";
import { adapters } from "../utils/codeParser";
import { analyzeCodeIssues } from "../utils/detectiveAnalyzer";
import "./CodeDNA.css";

export default function CodeDNA() {
  const { graphData: g, navigateToLocation } = useGraph();
  const [view, setView] = useState("structure");
  const [selection, setSelection] = useState(null);
  const [query,setQuery]=useState(""),[compare,setCompare]=useState("");
  const files = Object.keys(g.files);
  const hot = g.nodes.filter(n => !n.nodeType && n.kind !== "module").sort((a,b) => (b.metrics?.complexity||0)-(a.metrics?.complexity||0));
  const issues = useMemo(()=>Object.keys(g.files).flatMap(f => analyzeCodeIssues(f,g.files[f],g)),[g]);
  const health = Math.max(0,Math.round(100-100*issues.length/Math.max(1,hot.length)));
  const modules = files.map(file => ({file, complexity:hot.filter(n=>n.file===file).reduce((s,n)=>s+(n.metrics?.complexity||0),0), lines:g.files[file]?.split("\n").length ?? g.fileMetadata?.find(m=>m.path===file)?.loc ?? 0}));
  const key = view === "structure" ? "complexity" : view==="issues"?"issues":"lines";
  modules.forEach(m=>{m.issues=issues.filter(i=>i.file===m.file).length;});
  const max = Math.max(1,...modules.map(m=>m[key]));
  const selected = modules.find(m=>m.file===selection);
  return <section className="fingerprint-page">
    <header className="fingerprint-header"><small>{g.project.name}</small><h1>Code DNA &amp; Health</h1><p>Structural fingerprint of the active repository.</p></header>
    <div className="fingerprint-metrics">{[["Source files",files.length],["Functions",hot.filter(isCallable).length],["Dependencies",g.edges.length],["Health score",health+"/100"]].map(([label,value])=><div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
    <div className="fingerprint-grid">
      <section className="fingerprint-panel">
        <h2>Structural fingerprint</h2>
        <div className="fingerprint-tabs">{[["structure","Complexity"],["density","Source lines"],["issues","Findings"]].map(([id,label])=><button key={id} aria-pressed={view===id} onClick={()=>setView(id)}>{label}</button>)}</div>
        <input aria-label="Filter modules" placeholder="Find module..." value={query} onChange={e=>setQuery(e.target.value)} style={{background:"var(--surface)",color:"var(--ink)",border:"1px solid var(--line)",padding:8,width:"100%"}}/><div className="fingerprint-tiles">{modules.filter(m=>m.file.toLowerCase().includes(query.toLowerCase())).sort((a,b)=>b[key]-a[key]).map(m=><button key={m.file} aria-pressed={selection===m.file} onClick={()=>{const n=hot.find(n=>n.file===m.file);navigateToLocation(m.file,n?.start_line||1,n?.id)}} title={m.file} className="fingerprint-tile" style={{"--strength":100*m[key]/max+"%"}}><span className="fingerprint-fill"/><span>{m.file}</span><strong>{m[key]}</strong></button>)}</div>
        <div className="fingerprint-legend"><span>Lower {key}</span><span>Higher</span></div>
        <label>Compare modules <select value={selection||""} onChange={e=>setSelection(e.target.value)}><option value="">Choose module</option>{files.map(f=><option key={f}>{f}</option>)}</select></label>
        {selected&&<div className="fingerprint-detail"><strong>{selected.file}</strong><span>Complexity {selected.complexity} · {selected.lines} lines</span><button onClick={()=>navigateToLocation(selected.file,1)}>Open source ↗</button><button onClick={()=>setSelection(null)}>Clear</button><label>Compare with <select value={compare} onChange={e=>setCompare(e.target.value)}><option value="">Choose module</option>{modules.filter(m=>m.file!==selected.file).map(m=><option key={m.file}>{m.file}</option>)}</select></label>{modules.filter(m=>m.file===compare&&m.file!==selected.file).map(m=><span key={m.file}>{m.file}: {m.complexity} complexity · {m.lines} lines · {m.issues} findings</span>)}{hot.filter(n=>n.file===selected.file).map(n=><button key={n.id} onClick={()=>navigateToLocation(n.file,n.start_line,n.id)}>{n.label} · {n.metrics?.complexity??0} ↗</button>)}</div>}
      </section>
      <section className="fingerprint-panel"><h2>Health indicator</h2><div className="fingerprint-score">{health}<small>/100</small></div><div className="fingerprint-track"><span style={{width:health+"%"}}/></div><p>Heuristic score based on detected issues per parsed symbol. {files.some(f=>typeof g.files[f]!=="string") && "Partial scan of loaded files."}</p><div className="fingerprint-stat"><span>Detected issues</span><strong>{issues.length}</strong></div><div className="fingerprint-stat"><span>Parsed symbols</span><strong>{hot.length}</strong></div><div className="fingerprint-stat"><span>Dependency edges</span><strong>{g.edges.length}</strong></div></section>
    </div>
    <div className="fingerprint-grid"><section className="fingerprint-panel"><h2>Language profile</h2>{adapters.map(a=>{const count=files.filter(f=>a.extensions.includes(f.split(".").pop().toLowerCase())).length;return count>0&&<div className="fingerprint-stat" key={a.name}><span>{a.name}</span><strong>{count} files</strong></div>})}</section><section className="fingerprint-panel"><h2>Complexity hotspots</h2>{hot.slice(0,10).map(n=><button className="fingerprint-row" key={n.id} onClick={()=>navigateToLocation(n.file,n.start_line,n.id)}><span>{n.label}</span><small>{n.metrics?.complexity} · {n.file}:{n.start_line}</small></button>)}</section></div>
  </section>;
}
