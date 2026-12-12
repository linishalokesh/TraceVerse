import { useState, useEffect, useMemo } from "react";
import { useGraph } from "../context/GraphContext";
import { generateReplay } from "../utils/replayEngine";
export default function LiveReplay() {
  const { graphData: g } = useGraph(),
    entries = g.nodes.filter((n) => !n.nodeType),
    [entry, select] = useState(entries[0]?.id),
    [choices, choose] = useState({}),
    [i, step] = useState(0),
    [play, run] = useState(false);
  const steps = useMemo(
      () => generateReplay(g, entry, choices),
      [g, entry, choices],
    ),
    s = steps[i];
  useEffect(() => {
    if (play && i < steps.length - 1) {
      const t = setTimeout(() => step(i + 1), 750);
      return () => clearTimeout(t);
    }
  }, [play, i, steps.length]);
  return (
    <section className="studio-page replay-page">
      <header>
        <small>{g.project.name} · Simulated trace</small>
        <h1>Live Replay</h1>
      </header>
      <label>
        Entry function{" "}
        <select
          value={entry || ""}
          onChange={(e) => {
            select(e.target.value);
            step(0);
            run(false);
          }}
        >
          {entries.map((n) => (
            <option key={n.id} value={n.id}>
              {n.label}
            </option>
          ))}
        </select>
      </label>
      <div className="studio-tabs">
        <button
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
      {s ? (
        <div className="studio-columns">
          <article>
            <small>
              {s.file}:{s.line} · {i + 1} / {steps.length}
            </small>
            <h2>
              {s.event} · {s.label}
            </h2>
            <pre>
              {g.files[s.file].split("\n").map((line, k) => (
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
            <h3>Simulated payload diff</h3>
            <pre>{JSON.stringify(s.diff, null, 2)}</pre>
            <h3>Call path</h3>
            <p>{s.callPath.join(" → ")}</p>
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
