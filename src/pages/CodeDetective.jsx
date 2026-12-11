import { useState } from "react";
import {
  Bug, Search, AlertTriangle, CheckCircle2,
  Lightbulb, Code2, ArrowRight, Sparkles
} from "lucide-react";
import "./CodeDetective.css";

const issues = [
  {
    id: 1,
    type: "Error",
    title: "Undefined variable",
    line: 4,
    description: "The variable 'total' is used before it is declared.",
    fix: "Declare and initialize total before using it.",
    code: "let total = 0;"
  },
  {
    id: 2,
    type: "Warning",
    title: "Possible division by zero",
    line: 8,
    description: "The divisor may be zero, causing a runtime error.",
    fix: "Check whether count is greater than zero before dividing.",
    code: "if (count !== 0) {\n  average = sum / count;\n}"
  },
  {
    id: 3,
    type: "Info",
    title: "Unused variable",
    line: 2,
    description: "The variable 'message' is declared but never used.",
    fix: "Remove the variable if it is not required.",
    code: "// Remove unused variable"
  }
];

const sampleCode = [
  "function calculateAverage(numbers) {",
  "  let message = 'Calculating';",
  "  let sum = 0;",
  "  total = numbers.length;",
  "",
  "  for (let number of numbers) {",
  "    sum += number;",
  "  }",
  "  let average = sum / count;",
  "  return average;",
  "}"
];

export default function CodeDetective() {
  const [selected, setSelected] = useState(issues[0]);
  const [scanned, setScanned] = useState(false);
  const [language, setLanguage] = useState("JavaScript");

  return (
    <div className="detective-page">
      <div className="detective-header">
        <div>
          <div className="detective-eyebrow">
            <Bug size={14} /> INTELLIGENT DEBUGGING
          </div>
          <h1>Code Detective</h1>
          <p>Find issues, understand their impact, and explore suggested fixes.</p>
        </div>

        <button className="detective-scan" onClick={() => setScanned(true)}>
          <Sparkles size={16} />
          Analyze Code
        </button>
      </div>

      <div className="detective-stats">
        <div className="detective-stat">
          <span>Detected issues</span>
          <strong>{scanned ? "3" : "—"}</strong>
        </div>
        <div className="detective-stat">
          <span>Errors</span>
          <strong className="error-number">1</strong>
        </div>
        <div className="detective-stat">
          <span>Warnings</span>
          <strong className="warning-number">1</strong>
        </div>
        <div className="detective-stat">
          <span>Code health</span>
          <strong className="health-number">Needs review</strong>
        </div>
      </div>

      <div className="detective-workspace">
        <section className="detective-code-panel">
          <div className="detective-panel-heading">
            <div>
              <Code2 size={17} />
              <strong>Source Code</strong>
            </div>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
            >
              <option>JavaScript</option>
              <option>Python</option>
              <option>Java</option>
            </select>
          </div>

          <div className="detective-file">
            <span>📄</span> calculateAverage.js
            <span className="file-status">SAMPLE FILE</span>
          </div>

          <div className="detective-code">
            {sampleCode.map((line, index) => {
              const issue = issues.find((item) => item.line === index + 1);

              return (
                <div
                  key={index}
                  className={`detective-code-line ${
                    issue ? "has-issue" : ""
                  } ${selected?.line === index + 1 ? "active-issue" : ""}`}
                  onClick={() => issue && setSelected(issue)}
                >
                  <span className="line-number">{index + 1}</span>
                  <code>{line || " "}</code>
                  {issue && (
                    <span className={`line-indicator ${issue.type.toLowerCase()}`}>
                      ●
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          <div className="detective-code-footer">
            <span><span className="status-dot" /> Sample code loaded</span>
            <span>{language}</span>
          </div>
        </section>

        <section className="detective-issues-panel">
          <div className="detective-panel-heading">
            <div>
              <Search size={17} />
              <strong>Issue Detection</strong>
            </div>
            <span className="issue-count">03 ISSUES</span>
          </div>

          <div className="detective-issue-list">
            {issues.map((issue) => (
              <button
                key={issue.id}
                className={`detective-issue ${
                  selected.id === issue.id ? "selected" : ""
                }`}
                onClick={() => setSelected(issue)}
              >
                <div className={`issue-icon ${issue.type.toLowerCase()}`}>
                  {issue.type === "Error" ? (
                    <AlertTriangle size={17} />
                  ) : issue.type === "Warning" ? (
                    <AlertTriangle size={17} />
                  ) : (
                    <Lightbulb size={17} />
                  )}
                </div>

                <div className="issue-content">
                  <strong>{issue.title}</strong>
                  <span>Line {issue.line} · {issue.type}</span>
                </div>

                <ArrowRight size={15} />
              </button>
            ))}
          </div>

          <div className="detective-detail">
            <div className="detail-label">SELECTED ISSUE</div>
            <h3>{selected.title}</h3>
            <p>{selected.description}</p>

            <div className="suggested-fix">
              <div className="suggested-fix-title">
                <Sparkles size={15} />
                Suggested Fix
              </div>
              <p>{selected.fix}</p>
              <pre>{selected.code}</pre>
            </div>

            <div className="detective-note">
              <CheckCircle2 size={15} />
              Review the suggestion before applying changes.
            </div>
          </div>
        </section>
      </div>

      <div className="detective-disclaimer">
        <Sparkles size={15} />
        Prototype preview — issue detection and fixes use predefined sample data.
      </div>
    </div>
  );
}