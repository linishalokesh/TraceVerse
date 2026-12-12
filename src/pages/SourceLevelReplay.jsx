import { useState, useEffect, useMemo } from "react";
import { useGraph } from "../context/GraphContext";
import { generateReplay } from "../utils/replayEngine";
export default function LiveReplay() {
  const { graphData: g, navigateToLocation } = useGraph(),
    entries = g.nodes.filter((n) => !n.nodeType),
    [entry, select] = useState(entries[0]?.id),
    [choices, choose] = useState({}),
    [i, step] = useState(0),
    [play, run] = useState(false);
  const [speed,setSpeed]=useState(1);
  const activeEntry=entries.some(n=>n.id===entry)?entry:entries[0]?.id;
  useEffect(()=>{step(0);run(false);choose({});},[g]);
  const steps = useMemo(
      () => generateReplay(g, activeEntry, choices),
      [g, activeEntry, choices],
    ),
    s = steps[Math.min(i,steps.length-1)];
  useEffect(() => {
    if (play && i < steps.length - 1) {
      const t = setTimeout(() => step(i + 1), 750/speed);
      return () => clearTimeout(t);
    }
  }, [play, i, steps.length,speed]);
  return (
    <section className="studio-page replay-page">
      <header>
        <small>{g.project.name} ┬╖ Simulated trace</small>
        <h1>Live Replay</h1>
      </header>
      <label>
        Entry function{" "}
        <select
          value={activeEntry || ""}
          onChange={(e) => {
            select(e.target.value);choose({});
            step(0);
            run(false);
          }}
        >
          {entries.map((n) => (
            <option key={n.id} value={n.id}>
              {n.label} ┬╖ {n.file}
            </option>
          ))}
        </select>
      </label>
      <div className="studio-tabs">
        <button disabled={!steps.length}
          onClick={() => {
            if (i === steps.length - 1) {
              step(0);
              run(true);
            } else run(!play);
          }}
        >
          {play && i < steps.length - 1 ? "Pause" : "Play"}
        </button>
        <button
          disabled={!i}
          onClick={() => {
            step(i - 1);
            run(false);
          }}
        >
          Previous
        </button>
        <button
          disabled={i >= steps.length - 1}
          onClick={() => {
            step(i + 1);
            run(false);
          }}
        >
          Next step
        </button>
      </div>
      <div className="studio-tabs" style={{flexWrap:"wrap",alignItems:"center"}}><label>Speed <select value={speed} onChange={e=>setSpeed(Number(e.target.value))}>{[.5,1,2,4].map(v=><option key={v} value={v}>{v}├ù</option>)}</select></label><input aria-label="Trace position" type="range" min="0" max={Math.max(0,steps.length-1)} value={Math.min(i,Math.max(0,steps.length-1))} onChange={e=>{run(false);step(Number(e.target.value));}}/><span>{steps.length?Math.min(i+1,steps.length):0} / {steps.length}</span><button onClick={()=>{run(false);step(0);choose({});}}>Reset</button></div>
      <p>Static simulation: branch choices and frame values are illustrative, not measured runtime data.</p>
      {s ? (
        <div className="studio-columns">
          <article>
            <small>
              {s.file}:{s.line} ┬╖ {i + 1} / {steps.length}
            </small>
            <h2>
              {s.event} ┬╖ {s.label}
            </h2>
            <pre>
              {(g.files[s.file]||"").split("\n").map((line, k) => (
                <code key={k} className={k + 1 === s.line ? "current" : ""}>
                  {k + 1} {line}
                  {"\n"}
                </code>
              ))}
            </pre>
            {s.branch && (
              <div>
                Branch{" "}
                {["True", "False"].map((v, k) => (
                  <button
                    key={v}
                    aria-pressed={s.value === !k}
                    onClick={() => {
                      run(false);
                      choose({ ...choices, [s.branch]: !k });
                    }}
                  >
                    {v}
                  </button>
                ))}
              </div>
            )}
          </article>
          <article>
            <button onClick={()=>navigateToLocation(s.file,s.line,s.node)}>Inspect source Γåù</button><h3>Trace timeline</h3><div style={{maxHeight:220,overflow:"auto"}}>{steps.map((v,k)=><button key={k} aria-pressed={k===i} style={{display:"block",width:"100%",textAlign:"left",padding:8,background:k===i?"var(--raised)":"transparent"}} onClick={()=>{run(false);step(k);}}>{k+1} ┬╖ {v.event} ┬╖ {v.label}:{v.line}</button>)}</div><h3>Simulated payload diff</h3>
            <pre>{JSON.stringify(s.diff, null, 2)}</pre>
            <h3>Call path</h3>
            <p>{s.callPath.join(" ΓåÆ ")}</p>
            <h3>Frame variables</h3>
            <pre>{JSON.stringify(s.state, null, 2)}</pre>
          </article>
        </div>
      ) : (
        <p>No traceable entry points.</p>
      )}
    </section>
  );
}
