import { isCallable } from "../utils/symbols";
import { useGraph } from "../context/useGraph";
import { analyzeCodeIssues } from "../utils/detectiveAnalyzer";
import {
  generateArchitectureSvg,
  generateReportContent,
  generateInteractiveHtml,
  downloadTextFile,
  downloadPngFromSvg,
  downloadSvg,
} from "../utils/exportEngine";
import { useState, useMemo } from "react";
import "./Reports.css";

const reportTypes = [
  {
    title: "Code Analysis Report",
    description: "Functions, dependencies, complexity and code structure.",
    details: ["Code structure", "Function breakdown", "Complexity overview"],
  },
  {
    title: "Architecture Report",
    description: "Module relationships and application architecture.",
    details: [
      "Module overview",
      "Dependency connections",
      "Architecture diagram",
    ],
  },
  {
    title: "Execution Report",
    description: "Static execution simulation; not measured runtime activity.",
    details: ["Simulated steps", "Entry point", "Trace limitations"],
  },
  {
    title: "Security & Impact Report",
    description: "Detected issues, warnings and potential code impact.",
    details: ["Detected issues", "Impact analysis", "Suggested improvements"],
  },
];

export default function Reports() {
  const [selected, setSelected] = useState(0);
  const [format, setFormat] = useState("MD");
  const [generated, setGenerated] = useState(false);

  const report = reportTypes[selected];

  const { graphData: g } = useGraph(),
    [error, setError] = useState("");
  const issues = useMemo(
    () =>
      Object.entries(g.files).flatMap(([f, s]) => analyzeCodeIssues(f, s, g)),
    [g],
  );
  const svg = useMemo(() => generateArchitectureSvg(g), [g]),
    visual = ["SVG", "PNG", "HTML"].includes(format);
  const content = generateReportContent({
    graphData: g,
    issues,
    reportType: report.title,
    format,
  });
  const hotspots = [...g.nodes]
    .sort((a, b) => (b.metrics?.complexity || 0) - (a.metrics?.complexity || 0))
    .slice(0, 3);
  async function downloadReport() {
    const name =
      g.project.name +
      "-" +
      report.title.toLowerCase().replaceAll(" ", "-") +
      "." +
      format.toLowerCase();
    setError("");
    setGenerated(false);
    try {
      if (format === "PNG") await downloadPngFromSvg(name, svg);
      else if (format === "SVG") downloadSvg(name, svg);
      else
        downloadTextFile(
          name,
          format === "HTML" ? generateInteractiveHtml(g) : content,
          { HTML: "text/html", MD: "text/markdown", JSON: "application/json" }[
            format
          ] || "text/plain",
        );
      setGenerated(true);
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <div className="reports-page">
      {/* HEADER */}

      <div className="reports-header">
        <div>
          <span className="reports-eyebrow">TRACEVERSE / DOCUMENTATION</span>

          <h1>Exportable Reports</h1>

          <p>Generate and export structured insights from your codebase.</p>
        </div>

        <div className="reports-header-meta">
          REPORT CENTER <span>04 TEMPLATES</span>
        </div>
      </div>

      {/* SUMMARY */}

      <div className="reports-summary">
        <div>
          <span>PROJECT FILES</span>
          <strong>{Object.keys(g.files).length}</strong>
        </div>

        <div>
          <span>FUNCTIONS</span>
          <strong>{g.nodes.filter(isCallable).length}</strong>
        </div>

        <div>
          <span>CALL EDGES</span>
          <strong className="reports-ready">{g.edges.length}</strong>
        </div>
      </div>

      {/* MAIN LAYOUT */}

      <div className="reports-layout">
        {/* REPORT SELECTION */}

        <section className="reports-templates">
          <div className="reports-section-heading">
            <div>
              <span className="reports-section-index">01 / SELECTION</span>
              <h2>Choose a report</h2>
              <p>Select the insights you want to export.</p>
            </div>
          </div>

          <div className="report-template-list">
            {reportTypes.map((item, index) => (
              <button
                key={item.title}
                className={`report-template ${
                  selected === index ? "active" : ""
                }`}
                onClick={() => {
                  setSelected(index);
                  setFormat(index===1?"SVG":"MD");
                  setGenerated(false);
                }}
              >
                <span className="template-number">0{index + 1}</span>

                <div className="report-template-content">
                  <strong>{item.title}</strong>
                  <span>{item.description}</span>
                </div>

                <span className="template-arrow">
                  {selected === index ? "●" : "↗"}
                </span>
              </button>
            ))}
          </div>

          <div className="reports-selection-note">
            <span>SELECTED TEMPLATE</span>
            <strong>{report.title}</strong>
            <p>{report.details.length} sections included in this report.</p>
          </div>
        </section>

        {/* REPORT PREVIEW */}

        <section className="report-preview">
          <div className="report-preview-heading">
            <div>
              <span className="reports-section-index">02 / PREVIEW</span>
              <h2>Document preview</h2>
            </div>

            <span className="preview-format">{format} / PREVIEW</span>
          </div>

          <div className="report-document">
            {Object.values(g.files).some(s=>typeof s!=="string") && <p>Findings cover loaded source files only.</p>}
            <div className="document-brand">
              <strong>
                TRACEVERSE<span>.</span>
              </strong>
              <span>CODE INTELLIGENCE PLATFORM</span>
            </div>

            <div className="document-rule" />

            <span className="document-tag">PROJECT ANALYTICS / REPORT</span>

            <h2>{report.title}</h2>

            <p className="document-description">{report.description}</p>

            <div className="document-meta">
              <div>
                <span>PROJECT</span>
                <strong>{g.project.name}</strong>
              </div>

              <div>
                <span>FINDINGS</span>
                <strong>{issues.length}</strong>
              </div>
            </div>

            <div className="document-rule" />

            {visual ? (
              <img
                className="report-diagram"
                alt="Architecture preview"
                src={"data:image/svg+xml," + encodeURIComponent(svg)}
              />
            ) : (
              <pre className="document-text">{content}</pre>
            )}
            <div className="document-summary">
              <span>HIGHEST COMPLEXITY</span>
              {hotspots.map((n) => (
                <p key={n.id}>
                  {n.label} · {n.metrics?.complexity} · {n.file}:{n.start_line}
                </p>
              ))}
              <span>FINDINGS</span>
              {issues.length ? (
                issues.map((i) => (
                  <p key={i.id}>
                    {i.title} · {i.file}:{i.line}
                  </p>
                ))
              ) : (
                <p>No findings from current static rules</p>
              )}
            </div>
            <div className="document-footer">
              <span>TRACEVERSE / CODE INTELLIGENCE</span>
              <span>{g.project.name}</span>
            </div>
          </div>

          {/* EXPORT CONTROLS */}

          <div className="report-export">
            <div className="report-format">
              <label>EXPORT FORMAT</label>

              <div className="report-format-options">
                {(selected===1?["SVG","PNG","HTML","MD","TXT","JSON"]:["MD","TXT","JSON"]).map((item) => (
                  <button
                    key={item}
                    className={format === item ? "active" : ""}
                    onClick={() => {
                      setFormat(item);
                      setGenerated(false);
                    }}
                  >
                    .{item}
                  </button>
                ))}
              </div>
            </div>

            <button className="report-download" onClick={downloadReport}>
              EXPORT REPORT <span>↓</span>
            </button>
          </div>

          {error && <p role="alert">{error}</p>}
          {generated && (
            <div className="report-success">
              Report export initiated.
            </div>
          )}
        </section>
      </div>

      <div className="reports-note">{g.project.name} / SOURCE ANALYSIS</div>
    </div>
  );
}
