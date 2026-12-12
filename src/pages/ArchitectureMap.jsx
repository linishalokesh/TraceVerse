import {
  lazy,
  Suspense,
  useState,
  useCallback
} from "react";

import { useGraph } from "../context/GraphContext";

import StudioGraph from "./StudioGraph";

const CodeCity = lazy(() =>
  import("../components/visualization/CodeCity.jsx")
);

export default function ArchitectureMap() {
  const {
    graphData: g,
    navigateToLocation,
    isMock
  } = useGraph();

  const [city, setCity] = useState(false);

  const [expanded, setExpanded] = useState([]);

  // Navigate to the selected source code

  const jump = useCallback(
    (node) =>
      navigateToLocation(
        node.file,
        node.start_line,
        node.id
      ),
    [navigateToLocation]
  );

  // Repository files

  const files = Object.keys(g.files || {});

  const group = (file) => "module:" + file;

  // Generate expandable architecture nodes

  const nodes = files.flatMap((file) => [
    {
      id: group(file),
      kind: "module",
      label: file,
      file
    },

    ...g.nodes.filter(
      (node) =>
        node.file === file &&
        (
          expanded.includes(file) ||
          node.nodeType
        )
    )
  ]);

  const ids = new Set(
    nodes.map((node) => node.id)
  );

  const byId = new Map(
    g.nodes.map((node) => [node.id, node])
  );

  const visible = (id) =>
    ids.has(id)
      ? id
      : group(byId.get(id)?.file);

  // Generate architecture connections

  const edges = g.edges
    .filter(
      (edge) =>
        edge.target &&
        !edge.uncertain
    )
    .map((edge) => ({
      ...edge,

      source: visible(edge.source),

      target: visible(edge.target)
    }))
    .filter(
      (edge) =>
        edge.source !== edge.target &&
        ids.has(edge.source) &&
        ids.has(edge.target)
    );

  return (
    <section className="studio-page">

      {/* Page header */}

      <header>

        <small>
          {g.project?.name || "TraceVerse"}
          {" · "}
          {isMock ? "SAMPLE GRAPH" : "REPOSITORY GRAPH"}
        </small>

        <h1>
          {city
            ? "3D Code City"
            : "Architecture Map"}
        </h1>

        <div className="studio-tabs">

          <button
            aria-pressed={!city}
            onClick={() => setCity(false)}
          >
            2D Map
          </button>

          <button
            aria-pressed={city}
            onClick={() => setCity(true)}
          >
            3D Code City
          </button>

        </div>

      </header>

      {/* 3D visualization */}

      {city ? (

        <Suspense
          fallback={<p>Loading 3D Code City…</p>}
        >

          <CodeCity />

        </Suspense>

      ) : (

        <>

          {/* Dynamic 2D architecture map */}

          <p>
            {files.length} modules · Select a file
            to expand its symbols.
          </p>

          <StudioGraph
            nodes={nodes}
            edges={edges}
            onSelect={(node) =>
              node.kind === "module" &&
              node.id === group(node.file)

                ? setExpanded((previous) =>
                    previous.includes(node.file)

                      ? previous.filter(
                          (file) =>
                            file !== node.file
                        )

                      : [
                          ...previous,
                          node.file
                        ]
                  )

                : jump(node)
            }
          />

        </>

      )}

    </section>
  );
}