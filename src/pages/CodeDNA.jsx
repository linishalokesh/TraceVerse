import { useGraph } from "../context/GraphContext";
import { adapters } from "../utils/codeParser";
import { analyzeCodeIssues } from "../utils/detectiveAnalyzer";
export default function CodeDNA() {
  const { graphData: g, navigateToLocation } = useGraph(),
    files = Object.keys(g.files),
    issues = files.flatMap((f) => analyzeCodeIssues(f, g.files[f], g)),
    hot = [...g.nodes]
      .filter((n) => !n.nodeType)
      .sort((a, b) => b.metrics.complexity - a.metrics.complexity);
  return (
    <section className="studio-page dna-page">
      <header>
        <small>{g.project.name}</small>
        <h1>Code DNA</h1>
      </header>
      <div className="dna-metrics">
        {Object.entries({
          Files: files.length,
          Functions: hot.filter((n) =>
            ["function", "procedure"].includes(n.kind),
          ).length,
          Edges: g.edges.length,
          "Health score": Math.max(
            0,
            Math.round(100 - (100 * issues.length) / Math.max(1, hot.length)),
          ),
        }).map(([label, v]) => (
          <div key={label}>
            <small>{label}</small>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <div className="studio-columns">
        <article>
          <h2>Language breakdown</h2>
          {adapters.map((a) => {
            const count = files.filter((f) =>
              a.extensions.includes(f.split(".").pop().toLowerCase()),
            ).length;
            return (
              count > 0 && (
                <p key={a.name}>
                  {a.name} · {count} files
                </p>
              )
            );
          })}
          <h3>Module complexity</h3>
          {files.map((f) => (
            <p key={f}>
              {f} ·{" "}
              {hot
                .filter((n) => n.file === f)
                .reduce((s, n) => s + n.metrics.complexity, 0)}
            </p>
          ))}
        </article>
        <article>
          <h2>Complexity hotspots</h2>
          {hot.slice(0, 10).map((n) => (
            <button
              className="studio-row"
              key={n.id}
              onClick={() => navigateToLocation(n.file, n.start_line, n.id)}
            >
              {n.label}
              <small>
                {n.metrics.complexity} · {n.file}:{n.start_line}
              </small>
            </button>
          ))}
        </article>
      </div>
    </section>
  );
}
