import GraphIntel from "./GraphIntel";
export default function ExplorerOverlay({
  mode,replay,openPanel,
  node,
  g,
  impact,
  issues,
  switchMode,
  startReplay,
  split,
  jump,
  line,
}) {
  if (!mode || !node?.id) return null;
  const callers = g.edges
    .filter((e) => e.target === node.id && !e.uncertain)
    .map((e) => g.nodes.find((n) => n.id === e.source))
    .filter(Boolean);
  const callees = g.edges
    .filter((e) => e.source === node.id)
    .map((e) => ({
      node: g.nodes.find((n) => n.id === e.target),
      label: g.nodes.find((n) => n.id === e.target)?.label || e.callee,
      uncertain: e.uncertain,
    }));
  return (
    <aside className="studio-overlay">
      {typeof g.files[node.file] !== "string" && <p>Source pending or unavailable.</p>}
      <button
        className="studio-close"
        aria-label="Close inspector"
        onClick={() => switchMode("")}
      >
        ×
      </button>
      <small>
        {mode} · {node.file}:{node.start_line}
      </small>
      {mode==="Replay"&&replay.step?<div className="replay-inspector"><h3>{node.label}</h3><small>{replay.step.event} · {replay.step.file}:{replay.step.line} · Step {replay.index+1} / {replay.total}</small><label>Entry <select value={replay.entry} onChange={e=>replay.start(e.target.value)}>{replay.entries.map(n=><option key={n.id} value={n.id}>{n.label} · {n.file}</option>)}</select></label><div><button onClick={replay.toggle}>{replay.playing?"Pause":"Play"}</button><button disabled={!replay.index} onClick={()=>replay.move(replay.index-1)}>Prev</button><button disabled={replay.index>=replay.total-1} onClick={()=>replay.move(replay.index+1)}>Next</button><button onClick={()=>replay.move(0)}>Reset</button><select aria-label="Playback speed" value={replay.speed} onChange={e=>replay.setSpeed(Number(e.target.value))}>{[0.5,1,2].map(v=><option key={v} value={v}>{v}x</option>)}</select></div>{replay.step.branch&&<div>Branch {["True","False"].map((s,i)=><button key={s} aria-pressed={replay.step.value===!i} onClick={()=>replay.branch(!i)}>{s}</button>)}</div>}<p>{replay.explanation}</p><pre>{g.files[node.file]?.split("\n").slice(node.start_line-1,node.end_line).map((s,i)=><code className={node.start_line+i===replay.step.line?"current":""} key={i}>{node.start_line+i}  {s}{"\n"}</code>)}</pre><output title={JSON.stringify(replay.step.diff)}>Diff · {JSON.stringify(replay.step.diff)}</output><button onClick={split}>Open in Split Editor</button></div>:mode === "Ask AI" ? (
        <GraphIntel key={node.id} graph={g} node={node} jump={jump} />
      ) : (
        <>
          <h3>{node.label}</h3>
          {mode === "Source" ? (
            <>
              <div className="overlay-chips">
                <span className="chip-stat">{node.kind}</span>
                <span className="chip-stat">{node.metrics?.loc ?? "—"} lines</span>
                <span className="chip-stat">CC {node.metrics?.complexity ?? "—"}</span>
              </div>
              {(callers.length > 0 || callees.length > 0) && (
                <div className="overlay-links">
                  {callers.map((c) => (
                    <button
                      key={"in-" + c.id}
                      className="link-chip caller"
                      onClick={() => jump(c.file, c.start_line, c.id)}
                      title={`Jump to caller ${c.label}`}
                    >
                      ← {c.label}
                    </button>
                  ))}
                  {callees.map((c, idx) =>
                    c.node ? (
                      <button
                        key={"out-" + c.node.id + "-" + idx}
                        className="link-chip callee"
                        onClick={() => jump(c.node.file, c.node.start_line, c.node.id)}
                        title={`Jump to ${c.label}`}
                      >
                        {c.label} →
                      </button>
                    ) : (
                      <span key={"ext-" + idx} className="link-chip muted">
                        {c.label}
                      </span>
                    ),
                  )}
                </div>
              )}
              <pre>
                {g.files[node.file]
                  ?.split("\n")
                  .slice(node.start_line - 1, node.end_line)
                  .map((s, i) => (
                    <code
                      className={node.start_line + i === line ? "current" : ""}
                      key={i}
                    >
                      {s
                        .split(
                          /\b(def|return|function|if|export|class|PERFORM|CALL|READ|WRITE)\b/g,
                        )
                        .map((t, j) => (j % 2 ? <b key={j}>{t}</b> : t))}
                      {"\n"}
                    </code>
                  ))}
              </pre>
              <div className="overlay-actions">
                <button className="primary-action" onClick={split}>Open in Split Editor</button>
                {!node.nodeType && startReplay && (
                  <button onClick={() => startReplay(node.id)}>Trace</button>
                )}
                <button onClick={() => switchMode("Blast Radius")}>Blast</button>
                <button onClick={() => switchMode("Ask AI")}>Ask AI</button>
              </div>
            </>
          ) : mode === "Blast Radius" ? (
            <p>
              {impact.risk} impact · {impact.upstream.length} upstream callers ·{" "}
              {impact.downstream.length} downstream dependencies
            </p>
          ) : (
            <>
              {issues.length ? (
                issues.map((i) => (
                  <button
                    key={i.id}
                    onClick={() => jump(i.file, i.line, node.id)}
                  >
                    {i.title} · line {i.line}
                  </button>
                ))
              ) : (
                <p>No findings in this symbol.</p>
              )}
            </>
          )}
        </>
      )}
      {["Blast Radius","Detective","Ask AI"].includes(mode) &&
        <button className="open-analyzer" onClick={()=>openPanel({
          "Blast Radius":"Impact Analysis", Detective:"Code Detective", "Ask AI":"AI Assistant"
        }[mode])}>{mode==="Ask AI"?"Open AI Assistant":"Open Full Analyzer"}</button>}
    </aside>
  );
}
