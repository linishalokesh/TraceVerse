import { useState } from "react";

import { useGraph } from "../context/GraphContext";

import BlastRadiusSimulator from "./BlastRadiusSimulator";
import DependencyAnalysis from "./DependencyAnalysis";

export default function ImpactAnalysis() {
  const { graph } = useGraph();

  const [view, setView] = useState("simulator");

  return (
    <section className="studio-page">

      <div className="studio-tabs">

        <button
          aria-pressed={view === "simulator"}
          onClick={() => setView("simulator")}
        >
          Blast-Radius Simulator
        </button>

        <button
          aria-pressed={view === "dependency"}
          onClick={() => setView("dependency")}
        >
          Dependency Analysis
        </button>

      </div>

      {view === "simulator" ? (
        <BlastRadiusSimulator graph={graph} />
      ) : (
        <DependencyAnalysis />
      )}

    </section>
  );
}