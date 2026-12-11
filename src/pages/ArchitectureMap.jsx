import { lazy, Suspense, useState, useCallback } from "react";
import { useGraph } from "../context/GraphContext";
import StudioGraph from "./StudioGraph";
const City = lazy(() => import("./CodeCity"));
export default function ArchitectureMap() {
  const { graphData: g, navigateToLocation } = useGraph(),
    [city, setCity] = useState(false),
    [expanded, setExpanded] = useState([]);
  const jump = useCallback(
    (n) => navigateToLocation(n.file, n.start_line, n.id),
    [navigateToLocation],
  );
  const files = Object.keys(g.files),
    group = (file) => "module:" + file;
  const nodes = files.flatMap((file) => [
    { id: group(file), kind: "module", label: file, file },
    ...g.nodes.filter(
      (n) => n.file === file && (expanded.includes(file) || n.nodeType),
    ),
  ]);
  const ids = new Set(nodes.map((n) => n.id)),
    byId = new Map(g.nodes.map((n) => [n.id, n]));
  const visible = (id) => (ids.has(id) ? id : group(byId.get(id)?.file));
  const edges = g.edges
    .filter((e) => e.target && !e.uncertain)
    .map((e) => ({
      ...e,
      source: visible(e.source),
      target: visible(e.target),
    }))
    .filter((e) => e.source !== e.target);
  return (
    <section className="studio-page">
      <header>
        <small>{g.project.name}</small>
        <h1>Architecture Map</h1>
        <div className="studio-tabs">
          {["2D Map", "3D Code City"].map((m, i) => (
            <button
              key={m}
              aria-pressed={city === Boolean(i)}
              onClick={() => setCity(Boolean(i))}
            >
              {m}
            </button>
          ))}
        </div>
      </header>
      {city ? (
        <Suspense fallback={<p>Loading city…</p>}>
          <City g={g} onSelect={jump} />
        </Suspense>
      ) : (
        <>
          <p>{files.length} modules · Select a file to expand its symbols.</p>
          <StudioGraph
            nodes={nodes}
            edges={edges}
            onSelect={(n) =>
              n.kind === "module" && n.id === group(n.file)
                ? setExpanded((prev) =>
                    prev.includes(n.file)
                      ? prev.filter((f) => f !== n.file)
                      : [...prev, n.file],
                  )
                : jump(n)
            }
          />
        </>
      )}
    </section>
  );
}
