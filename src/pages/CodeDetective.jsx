import { useGraph } from "../context/GraphContext";
import {
  analyzeCodeIssues,
  generateDetectiveChallenges,
} from "../utils/detectiveAnalyzer";
import { useState, useMemo } from "react";
import "./CodeDetective.css";

export default function CodeDetective() {
  const { graphData: g, navigateToLocation } = useGraph();
  const [file, setFile] = useState(Object.keys(g.files)[0]),
    [paste, setPaste] = useState(""),
    [language, setLanguage] = useState("py");

  const custom = file === ":paste",
    source = custom ? paste : g.files[file] || "",
    sampleCode = source.split(/\r?\n/);
  const issues = useMemo(
    () => analyzeCodeIssues(custom ? "pasted." + language : file, source, g),
    [file, source, g, language, custom],
  );
  const [issueId, setIssueId] = useState(null),
    selected = issues.find((i) => i.id === issueId) || issues[0],
    setSelected = (i) => setIssueId(i.id);
  const [mode, setMode] = useState("Issue Scanner"),
    [index, next] = useState(0),
    [answers, answer] = useState({}),
    [hint, showHint] = useState(false);
  const quizzes = useMemo(() => generateDetectiveChallenges(g), [g]),
    q = quizzes[index];
  return (
    <div className="detective-page">
      <div className="detective-header">
        <div>
          <span className="detective-eyebrow">TRACEVERSE / CODE ANALYSIS</span>

          <h1>Code Detective</h1>

          <p>
            Find issues, understand their impact, and explore suggested fixes.
          </p>
        </div>

        <div className="detective-modes">
          {["Issue Scanner", "Detective Challenges"].map((m) => (
            <button
              key={m}
              aria-pressed={mode === m}
              onClick={() => setMode(m)}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {mode === "Detective Challenges" ? (
        <article className="detective-detail">
          {q ? (
            <>
              <span className="detail-label">
                Challenge {index + 1} / {quizzes.length} · Score{" "}
                {quizzes.filter((v, i) => answers[i] === v.answerIndex).length}
              </span>
              <h3>{q.question}</h3>
              {q.options.map((o, i) => (
                <button
                  className="detective-issue"
                  disabled={index in answers}
                  key={o}
                  onClick={() => answer({ ...answers, [index]: i })}
                >
                  {o}
                </button>
              ))}
              <button onClick={() => showHint(!hint)}>Hint</button>
              {hint && <p>{q.hint}</p>}
              {index in answers && (
                <p>
                  {answers[index] === q.answerIndex
                    ? "Correct."
                    : "Answer: " + q.options[q.answerIndex]}{" "}
                  {q.explanation}
                </p>
              )}
              <button
                onClick={() => navigateToLocation(q.targetFile, q.targetLine)}
              >
                Inspect in Code Explorer
              </button>
              <button
                onClick={() => {
                  next((index + 1) % quizzes.length);
                  showHint(false);
                }}
              >
                Next challenge
              </button>
            </>
          ) : (
            <p>No challenges available.</p>
          )}
        </article>
      ) : (
        <>
          <div className="detective-stats">
            <div className="detective-stat">
              <span>DETECTED ISSUES</span>
              <strong>{issues.length}</strong>
            </div>

            <div className="detective-stat">
              <span>ERRORS</span>
              <strong className="error-number">
                {issues.filter((i) => i.type === "Error").length}
              </strong>
            </div>

            <div className="detective-stat">
              <span>WARNINGS</span>
              <strong className="warning-number">
                {issues.filter((i) => i.type === "Warning").length}
              </strong>
            </div>

            <div className="detective-stat">
              <span>CODE HEALTH</span>
              <strong className="health-number">
                {issues.length ? "Review needed" : "Healthy"}
              </strong>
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
                  aria-label="Source file"
                  value={file}
                  onChange={(e) => setFile(e.target.value)}
                >
                  {Object.keys(g.files).map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                  <option value=":paste">Paste code</option>
                </select>
              </div>

              <div className="detective-file">
                <span>{custom ? "Pasted code" : file}</span>
                <span className="file-status">
                  {custom ? "DRAFT" : "PROJECT FILE"}
                </span>
              </div>

              {custom && (
                <>
                  <select
                    aria-label="Language"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                  >
                    {["py", "js", "ts"].map((l) => (
                      <option key={l}>{l}</option>
                    ))}
                  </select>
                  <textarea
                    aria-label="Pasted code"
                    value={paste}
                    onChange={(e) => setPaste(e.target.value)}
                  />
                </>
              )}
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
                      <span className="line-number">
                        {String(index + 1).padStart(2, "0")}
                      </span>

                      <code>{line || " "}</code>

                      {issue && (
                        <span
                          className={`line-indicator ${issue.type.toLowerCase()}`}
                        >
                          {issue.type.toUpperCase()}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="detective-code-footer">
                <span>SOURCE ANALYSIS</span>
                <span>{custom ? language : file?.split(".").pop()}</span>
              </div>
            </section>

            {/* ISSUE DETECTION */}

            <section className="detective-issues-panel">
              <div className="detective-panel-heading">
                <div>
                  <span className="panel-index">02</span>
                  <strong>ISSUE DETECTION</strong>
                </div>

                <span className="issue-count">{issues.length} ISSUES</span>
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

              {selected ? (
                <div className="detective-detail">
                  <span className="detail-label">
                    SELECTED ISSUE / {String(selected.id).padStart(2, "0")}
                  </span>

                  <h3>{selected.title}</h3>

                  <span
                    className={`detail-severity ${selected.type.toLowerCase()}`}
                  >
                    {selected.type.toUpperCase()}
                  </span>

                  <p>{selected.description}</p>

                  <div className="suggested-fix">
                    <span className="suggested-fix-title">SUGGESTED FIX</span>

                    <p>{selected.fix}</p>

                    <pre>{selected.code}</pre>
                  </div>

                  <div className="detective-note">
                    {!custom && (
                      <button
                        onClick={() => navigateToLocation(file, selected.line)}
                      >
                        Inspect line {selected.line}
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <p className="detective-detail">0 issues — Healthy</p>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
