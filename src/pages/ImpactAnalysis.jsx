import { useState } from "react";
import { useGraph } from "../context/GraphContext";
import { analyzeImpact } from "../utils/impactAnalyzer";
export default function ImpactAnalysis() {
  const { graphData: g, navigateToLocation } = useGraph(),
    [target, select] = useState(g.nodes[0]?.id),
    result = analyzeImpact(g, target);
  return (
    <section className="studio-page">
      <header>
        <small>{g.project.name}</small>
        <h1>Impact Analysis</h1>
      </header>
      <label>
        Change target{" "}
        <select value={target || ""} onChange={(e) => select(e.target.value)}>
          {g.nodes.map((n) => (
            <option key={n.id} value={n.id}>
              {n.label} · {n.file}
            </option>
          ))}
        </select>
      </label>
      <div className="impact-summary" data-risk={String(result.risk).toLowerCase()}>
        <h2>{result.risk} impact</h2>
        <p>{result.affected.length} reachable symbols</p>
      </div>
      <div className="studio-columns">
        {["upstream", "downstream"].map((k) => (
          <article key={k}>
            <h3>
              {k === "upstream"
                ? "Upstream callers"
                : "Downstream dependencies"}
            </h3>
            {result[k].length ? (
              result[k].map((id) => {
                const n = g.nodes.find((v) => v.id === id);
                return (
                  n && (
                    <button
                      className="studio-row"
                      key={id}
                      onClick={() =>
                        navigateToLocation(n.file, n.start_line, id)
                      }
                    >
                      {n.label}
                      <small>
                        {n.file}:{n.start_line}
                      </small>
                    </button>
                  )
                );
              })
            ) : (
              <p>No resolved connections.</p>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
