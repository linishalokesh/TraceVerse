import { useGraph } from "../context/useGraph";
import {
  analyzeCodeIssues,
  generateDetectiveChallenges,
} from "../utils/detectiveAnalyzer";
import { useState, useMemo, useEffect, useRef } from "react";
import "./CodeDetective.css";

export default function CodeDetective() {
  const { graphData: g, activeFile, ensureSource, navigateToLocation } = useGraph();
  const [chosenFile, setFile] = useState(activeFile || Object.keys(g.files)[0]),
    [paste, setPaste] = useState(""),
    [language, setLanguage] = useState("py");

  const file = chosenFile === ":paste" || Object.hasOwn(g.files, chosenFile) ? chosenFile : Object.keys(g.files)[0];
  const [scope,setScope]=useState("project"), [severity,setSeverity]=useState("All"), [query,setQuery]=useState(""), [reviewed,setReviewed]=useState({}), [hideReviewed,setHideReviewed]=useState(false);
  const custom = file === ":paste",
    source = custom ? paste : g.files[file] || "",
    sampleCode = source.split(/\r?\n/);
  useEffect(()=>{if(!custom) void ensureSource(file);},[custom,file,ensureSource]);
  const issues = useMemo(
    () => analyzeCodeIssues(custom ? "pasted." + language : file, source, g),
    [file, source, g, language, custom],
  );
  const projectIssues=useMemo(()=>Object.entries(g.files).flatMap(([f,code])=>analyzeCodeIssues(f,code,g)),[g]);
  const findings=custom||scope==="file"?issues:projectIssues;
  const filtered=findings.filter(i=>(severity==="All"||i.type===severity)&&(!hideReviewed||!reviewed[i.id])&&(i.title+" "+i.file+" "+i.description).toLowerCase().includes(query.toLowerCase()));
  const [issueId, setIssueId] = useState(null),
    selected = filtered.find(i=>i.id===issueId)||filtered.find(i=>i.file===file),
    setSelected = (i) => {setIssueId(i.id);if(!custom)setFile(i.file);};
  const lineRef=useRef(null);
  useEffect(()=>{lineRef.current?.scrollIntoView({block:"nearest",inline:"nearest"});},[selected?.id,file]);
  const [mode, setMode] = useState("Issue Scanner"),
    [index, next] = useState(0),
    [answers, answer] = useState({}),
    [hint, showHint] = useState(false);
  const quizzes = useMemo(() => mode==="Detective Challenges"?generateDetectiveChallenges(g):[], [g,mode]),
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
                Inspect in Studio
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
          <div className="studio-tabs" style={{flexWrap:"wrap",alignItems:"center"}}>
            {["project","file"].map(v=><button key={v} disabled={custom} aria-pressed={scope===v&&!custom} onClick={()=>{setScope(v);setIssueId(null);}}>{v==="project"?"Entire repository":"Current file"}</button>)}
            <select aria-label="Severity filter" value={severity} onChange={e=>setSeverity(e.target.value)}>{["All","Error","Warning"].map(v=><option key={v}>{v}</option>)}</select>
            <input aria-label="Search issues" placeholder="Search findings or files" value={query} onChange={e=>setQuery(e.target.value)} style={{background:"var(--surface)",color:"var(--ink)",border:"1px solid var(--line)",padding:8}}/>
            <label><input type="checkbox" checked={hideReviewed} onChange={e=>setHideReviewed(e.target.checked)}/> Hide reviewed</label>
          </div>
          <div className="detective-stats">
            <div className="detective-stat">
              <span>DETECTED ISSUES</span>
              <strong>{findings.length}</strong>
            </div>

            <div className="detective-stat">
              <span>ERRORS</span>
              <strong className="error-number">
                {findings.filter((i) => i.type === "Error").length}
              </strong>
            </div>

            <div className="detective-stat">
              <span>WARNINGS</span>
              <strong className="warning-number">
                {findings.filter((i) => i.type === "Warning").length}
              </strong>
            </div>

            <div className="detective-stat">
              <span>REVIEWED</span>
              <strong className="health-number">
                {findings.filter(i=>reviewed[i.id]).length} / {findings.length}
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
                  onChange={(e) => {setFile(e.target.value);setIssueId(null);}}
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
                  {custom ? "DRAFT" : typeof g.files[file] === "string" ? "PROJECT FILE" : "SOURCE PENDING OR UNAVAILABLE"}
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
                      } ${selected?.file === (custom?"pasted."+language:file) && selected?.line === index + 1 ? "active-issue" : ""}`}
                      ref={selected?.line===index+1&&selected?.file===(custom?"pasted."+language:file)?lineRef:null}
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

                <span className="issue-count">{filtered.length} / {findings.length} FINDINGS</span>
              </div>

              <div className="detective-issue-list">
                {filtered.map((issue) => (
                  <button
                    key={issue.id}
                    className={`detective-issue ${
                      selected?.id === issue.id ? "selected" : ""
                    }`}
                    onClick={() => setSelected(issue)}
                  >
                    <div className="issue-content">
                      <strong>{issue.title}</strong>

                      <span>
                        {issue.file}:{issue.line} / {issue.type.toUpperCase()} {reviewed[issue.id]?" · REVIEWED":""}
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
                    SELECTED FINDING / {selected.file}:{selected.line}
                  </span>

                  <h3>{selected.title}</h3>

                  <span
                    className={`detail-severity ${selected.type.toLowerCase()}`}
                  >
                    {selected.type.toUpperCase()}
                  </span>

                  <p>{selected.description}</p>

                  <div className="suggested-fix">
                    <span className="suggested-fix-title">SUGGESTED FIX / SOURCE EVIDENCE</span>

                    <p>{selected.fix}</p>

                    <pre>{selected.code}</pre>
                  </div>

                  <div className="detective-note">
                    <button onClick={()=>setReviewed(v=>({...v,[selected.id]:!v[selected.id]}))}>{reviewed[selected.id]?"Mark unreviewed":"Mark reviewed"}</button>
                    {!custom && (
                      <button
                        onClick={() => navigateToLocation(selected.file, selected.line)}
                      >
                        Inspect line {selected.line}
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <p className="detective-detail">{filtered.length?"Select a finding to inspect.":"No matching findings. This does not guarantee bug-free code."}</p>
              )}
            </section>
          </div>
          <p style={{color:"var(--muted)",fontSize:12}}>Static heuristic findings require human review. Review status is session-only and does not modify source files.</p>
        </>
      )}
    </div>
  );
}
