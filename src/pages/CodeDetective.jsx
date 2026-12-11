
import { useState } from "react";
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
    line: 9,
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
          <span className="detective-eyebrow">
            TRACEVERSE / CODE ANALYSIS
          </span>

          <h1>Code Detective</h1>

          <p>
            Find issues, understand their impact, and explore suggested fixes.
          </p>
        </div>

        <button
          className="detective-scan"
          onClick={() => setScanned(true)}
        >
          ANALYZE CODE <span>↗</span>
        </button>
      </div>

      {/* STATISTICS */}

      <div className="detective-stats">
        <div className="detective-stat">
          <span>DETECTED ISSUES</span>
          <strong>{scanned ? "03" : "—"}</strong>
        </div>

        <div className="detective-stat">
          <span>ERRORS</span>
          <strong className="error-number">01</strong>
        </div>

        <div className="detective-stat">
          <span>WARNINGS</span>
          <strong className="warning-number">01</strong>
        </div>

        <div className="detective-stat">
          <span>CODE HEALTH</span>
          <strong className="health-number">Review needed</strong>
        </div>
      </div>

      {/* MAIN WORKSPACE */}

      <div className="detective-workspace">

        {/* SOURCE CODE */}

        <section className="detective-code-panel">

          <div className="detective-panel-heading">
            <div>
              <span className="panel-index">01</span>
              <strong>SOURCE CODE</strong>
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
            <span>calculateAverage.js</span>
            <span className="file-status">SAMPLE FILE</span>
          </div>

          <div className="detective-code">
            {sampleCode.map((line, index) => {
              const issue = issues.find(
                (item) => item.line === index + 1
              );

              return (
                <div
                  key={index}
                  className={`detective-code-line ${
                    issue ? "has-issue" : ""
                  } ${
                    selected?.line === index + 1 ? "active-issue" : ""
                  }`}
                  onClick={() => issue && setSelected(issue)}
                >
                  <span className="line-number">
                    {String(index + 1).padStart(2, "0")}
                  </span>

                  <code>{line || " "}</code>

                  {issue && (
                    <span className={`line-indicator ${issue.type.toLowerCase()}`}>
                      {issue.type.toUpperCase()}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          <div className="detective-code-footer">
            <span>SAMPLE CODE LOADED</span>
            <span>{language}</span>
          </div>

        </section>

        {/* ISSUE DETECTION */}

        <section className="detective-issues-panel">

          <div className="detective-panel-heading">
            <div>
              <span className="panel-index">02</span>
              <strong>ISSUE DETECTION</strong>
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
                <div className="issue-content">
                  <strong>{issue.title}</strong>

                  <span>
                    LINE {issue.line} / {issue.type.toUpperCase()}
                  </span>
                </div>

                <span className="issue-arrow">↗</span>
              </button>
            ))}
          </div>

          {/* SELECTED ISSUE DETAILS */}

          <div className="detective-detail">

            <span className="detail-label">
              SELECTED ISSUE / {String(selected.id).padStart(2, "0")}
            </span>

            <h3>{selected.title}</h3>

            <span className={`detail-severity ${selected.type.toLowerCase()}`}>
              {selected.type.toUpperCase()}
            </span>

            <p>{selected.description}</p>

            <div className="suggested-fix">
              <span className="suggested-fix-title">
                SUGGESTED FIX
              </span>

              <p>{selected.fix}</p>

              <pre>{selected.code}</pre>
            </div>

            <div className="detective-note">
              Review the suggestion before applying changes.
            </div>

          </div>

        </section>

      </div>

      <div className="detective-disclaimer">
        SAMPLE ANALYSIS DATA / PREDEFINED PROTOTYPE RESPONSES
      </div>

    </div>
  );
}
