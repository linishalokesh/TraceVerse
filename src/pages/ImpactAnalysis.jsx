import { useState } from "react";
import { ArrowDownLeft, ArrowUpRight, GitFork, ArrowRight } from "lucide-react";
import { useGraph } from "../context/GraphContext";
import { analyzeImpact } from "../utils/impactAnalyzer";

export default function ImpactAnalysis() {
  const { graphData: g, navigateToLocation } = useGraph();
  const [target, select] = useState(g.nodes[0]?.id);
  const selected = g.nodes.find(n => n.id === target) || g.nodes[0];
  const result = analyzeImpact(g, selected?.id);
  const jump = n => navigateToLocation(n.file, n.start_line, n.id);
  return (
    <section className="studio-page impact-page">
      <header><small>{g.project.name}</small><h1>Impact Analysis</h1><p>Inspect the dependencies of a symbol before changing it.</p></header>
      <div className="impact-toolbar">
        <label>Analyze symbol <select value={selected?.id || ""} onChange={e => select(e.target.value)}>{g.nodes.map(n => <option key={n.id} value={n.id}>{n.label} · {n.file}</option>)}</select></label>
        <span className="impact-risk" data-risk={String(result.risk).toLowerCase()}>{result.risk} impact</span>
      </div>
      <div className="impact-flow">
        <div><ArrowDownLeft size={18}/><strong>{result.upstream.length}</strong><span>Upstream callers</span></div>
        <ArrowRight className="impact-arrow" size={20}/>
        <div className="impact-target"><GitFork size={18}/><strong>{selected?.label || "No symbol"}</strong><span>{selected?.file || "Select a source file"}</span></div>
        <ArrowRight className="impact-arrow" size={20}/>
        <div><ArrowUpRight size={18}/><strong>{result.downstream.length}</strong><span>Downstream dependencies</span></div>
      </div>
      <div className="impact-table">
        <div className="impact-table-title"><h2>Reachable symbols</h2><span>{result.affected.length} affected</span></div>
        {["upstream","downstream"].map(k => (
          <div className="impact-group" key={k}>
            <h3>{k === "upstream" ? "Upstream callers" : "Downstream dependencies"} <span>{result[k].length}</span></h3>
            {result[k].length ? result[k].map(id => {
              const n = g.nodes.find(v => v.id === id);
              return n && <button className="impact-entry" key={id} onClick={() => jump(n)}><span>{n.label}</span><small>{n.file}:{n.start_line}</small><ArrowUpRight size={15}/></button>;
            }) : <p>No resolved connections.</p>}
          </div>
        ))}
      </div>
    </section>
  );
}
