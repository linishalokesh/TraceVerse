import { useState } from "react";

import { useGraph } from "../context/GraphContext";

import VisualExecutionReplay from "./VisualExecutionReplay";

import SourceLevelReplay from "./SourceLevelReplay";

export default function LiveReplay() {
  const { graph } = useGraph();

  const [view, setView] = useState("visual");

  return (
    <section className="studio-page">

      <div className="studio-tabs">

        <button
          aria-pressed={view === "visual"}
          onClick={() => setView("visual")}
        >
          Visual Execution Replay
        </button>

        <button
          aria-pressed={view === "source"}
          onClick={() => setView("source")}
        >
          Source-Level Replay
        </button>

      </div>

      {view === "visual" ? (
        <VisualExecutionReplay graph={graph} />
      ) : (
        <SourceLevelReplay />
      )}

    </section>
  );
}