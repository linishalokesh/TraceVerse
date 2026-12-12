import { useState, useMemo, useEffect } from "react";

import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  Handle,
  Position,
  MarkerType
} from "@xyflow/react";

import {
  Radar,
  AlertTriangle,
  GitBranch,
  Activity,
  Play,
  RotateCcw,
  ShieldAlert,
  FileCode,
  Layers,
  Zap
} from "lucide-react";

import {
  analyzeImpact,
  getImpactCategory,
  generateImpactTimeline
} from "../utils/graphAnalysis";

import { useGraph } from "../context/GraphContext";

import "@xyflow/react/dist/style.css";
import "./ImpactAnalysis.css";

const COLORS = {
  selected: "#ef4444",
  direct: "#f97316",
  indirect: "#eab308",
  unaffected: "#475569",
  normal: "#38bdf8"
};

// Custom interactive graph node

function ImpactNode({ data }) {
  const color = COLORS[data.category];

  return (
    <div
      className={`blast-node blast-node-${data.category}`}
      style={{ "--node-color": color }}
    >
      <Handle
        type="target"
        position={Position.Left}
        style={{ background: color }}
      />

      <div className="blast-node-header">
        <FileCode size={16} />
        <span>{data.folder}</span>
      </div>

      <strong>{data.label}</strong>

      <div className="blast-node-metrics">
        <span>{data.loc} LOC</span>
        <span>CX {data.complexity}</span>
      </div>

      <div className="blast-node-status">
        {data.category === "selected"
          ? "CHANGE SOURCE"
          : data.category === "direct"
            ? "DIRECT IMPACT"
            : data.category === "indirect"
              ? "INDIRECT IMPACT"
              : data.category === "normal"
                ? "READY"
                : "UNAFFECTED"}
      </div>

      <Handle
        type="source"
        position={Position.Right}
        style={{ background: color }}
      />
    </div>
  );
}

const nodeTypes = {
  impactNode: ImpactNode
};

// Arrange nodes according to impact depth

function createGraphNodes(
  graph,
  analysis,
  currentDepth
) {
  const groups = {};

  graph.nodes.forEach((node, index) => {
    let level = 0;

    if (analysis) {
      if (node.id === analysis.selectedNode.id) {
        level = 0;
      } else {
        const impact = analysis.upstream.find(
          (item) => item.id === node.id
        );

        level = impact
          ? impact.depth
          : analysis.maxDepth + 1;
      }
    } else {
      level = Math.floor(index / 3);
    }

    if (!groups[level]) {
      groups[level] = [];
    }

    groups[level].push(node);
  });

  return Object.entries(groups).flatMap(
    ([level, members]) =>
      members.map((node, index) => {
        let category = getImpactCategory(
          node.id,
          analysis
        );

        const impact = analysis?.upstream.find(
          (item) => item.id === node.id
        );

        if (
          impact &&
          impact.depth > currentDepth
        ) {
          category = "unaffected";
        }

        return {
          id: node.id,
          type: "impactNode",

          position: {
            x: Number(level) * 280,
            y:
              index * 160 -
              ((members.length - 1) * 160) / 2
          },

          data: {
            ...node,
            category
          },

          draggable: false
        };
      })
  );
}

// Generate dependency edges

function createGraphEdges(
  graph,
  analysis,
  currentDepth
) {
  const visibleAffected = new Set(
    analysis?.upstream
      .filter(
        (node) => node.depth <= currentDepth
      )
      .map((node) => node.id) || []
  );

  if (analysis) {
    visibleAffected.add(
      analysis.selectedNode.id
    );
  }

  return graph.edges
    .filter((edge) => !edge.uncertain)
    .map((edge) => {
      const active =
        visibleAffected.has(edge.source) &&
        visibleAffected.has(edge.target);

      const color = active
        ? "#f97316"
        : "#334155";

      return {
        id: edge.id,
        source: edge.source,
        target: edge.target,
        type: "smoothstep",
        animated: active,

        style: {
          stroke: color,
          strokeWidth: active ? 2.5 : 1.2,
          opacity: active ? 1 : 0.5
        },

        markerEnd: {
          type: MarkerType.ArrowClosed,
          color
        }
      };
    });
}

// Main component

export default function BlastRadiusSimulator({
  graph
}) {
  const { navigateToLocation } = useGraph();

  // Use only resolved static dependencies

  const analysisGraph = useMemo(
    () => ({
      ...graph,
      edges: graph.edges.filter(
        (edge) => !edge.uncertain
      )
    }),
    [graph]
  );

  const [selectedId, setSelectedId] =
    useState(graph.nodes[0]?.id || "");

  const [analysis, setAnalysis] =
    useState(null);

  const [currentDepth, setCurrentDepth] =
    useState(0);

  const [isPlaying, setIsPlaying] =
    useState(false);

  const [speed, setSpeed] =
    useState(1);

  const [inspectedId, setInspectedId] =
    useState(null);

  const [runId, setRunId] =
    useState(0);

  // Reset when a new repository is loaded

  useEffect(() => {
    setSelectedId(graph.nodes[0]?.id || "");
    setAnalysis(null);
    setCurrentDepth(0);
    setIsPlaying(false);
    setInspectedId(null);
    setRunId((id) => id + 1);
  }, [graph]);

  // Generate propagation timeline

  const timeline = useMemo(
    () => generateImpactTimeline(analysis),
    [analysis]
  );

  const nodes = useMemo(
    () =>
      createGraphNodes(
        analysisGraph,
        analysis,
        currentDepth
      ),
    [analysisGraph, analysis, currentDepth]
  );

  const edges = useMemo(
    () =>
      createGraphEdges(
        analysisGraph,
        analysis,
        currentDepth
      ),
    [analysisGraph, analysis, currentDepth]
  );

  const inspectedNode = graph.nodes.find(
    (node) => node.id === inspectedId
  );

  const visibleAffected =
    analysis?.upstream.filter(
      (node) => node.depth <= currentDepth
    ) || [];

  // Animated BFS propagation

  useEffect(() => {
    if (!isPlaying || !analysis) return;

    if (currentDepth >= analysis.maxDepth) {
      setIsPlaying(false);
      return;
    }

    const timer = setTimeout(() => {
      setCurrentDepth((depth) => depth + 1);
    }, 1100 / speed);

    return () => clearTimeout(timer);
  }, [
    isPlaying,
    analysis,
    currentDepth,
    speed
  ]);

  // Start simulation

  function runSimulation() {
    const result = analyzeImpact(
      analysisGraph,
      selectedId
    );

    if (!result) return;

    setAnalysis(result);
    setCurrentDepth(0);
    setInspectedId(selectedId);
    setIsPlaying(true);
    setRunId((id) => id + 1);
  }

  // Reset simulation

  function resetSimulation() {
    setAnalysis(null);
    setCurrentDepth(0);
    setIsPlaying(false);
    setInspectedId(null);
    setRunId((id) => id + 1);
  }

  // Playback controls

  function togglePlayback() {
    if (!analysis) return;

    if (currentDepth >= analysis.maxDepth) {
      setCurrentDepth(0);
      setIsPlaying(true);
      return;
    }

    setIsPlaying((playing) => !playing);
  }

  // Open selected symbol in Code Explorer

  function openSource(node) {
    if (!node?.file) return;

    navigateToLocation(
      node.file,
      node.start_line || 1,
      node.id
    );
  }

  return (
    <div className="blast-page">

      {/* Page heading */}

      <header className="blast-heading">
        <div>
          <span className="blast-eyebrow">
            TRACEVERSE / PREDICTIVE ANALYSIS
          </span>

          <h1>Blast-Radius Simulator</h1>

          <p>
            Simulate code changes and visualize
            potential impact across your codebase
            before modifying a single line.
          </p>
        </div>

        <span className="blast-status">
          <i />

          {graph.repository?.isMock
            ? "SAMPLE GRAPH"
            : "ANALYSIS ENGINE READY"}
        </span>
      </header>

      {/* Statistics */}

      <div className="blast-stats">

        <div className="blast-stat">
          <Radar size={19} />

          <span>AFFECTED SYMBOLS</span>

          <strong>
            {visibleAffected.length}

            <small>
              / {analysis?.affectedNodes.length || 0}
            </small>
          </strong>
        </div>

        <div className="blast-stat">
          <GitBranch size={19} />

          <span>DIRECT IMPACT</span>

          <strong>
            {analysis?.directImpact.length || 0}
          </strong>
        </div>

        <div className="blast-stat">
          <Layers size={19} />

          <span>INDIRECT IMPACT</span>

          <strong>
            {analysis?.indirectImpact.length || 0}
          </strong>
        </div>

        <div className="blast-stat">
          <ShieldAlert size={19} />

          <span>ESTIMATED RISK</span>

          <strong
            className={`blast-risk-${
              analysis?.riskLevel?.toLowerCase() ||
              "none"
            }`}
          >
            {analysis?.riskLevel || "—"}
          </strong>
        </div>

      </div>

      {/* Simulation configuration */}

      <section className="blast-config">

        <div className="blast-config-field">

          <label>SELECT SYMBOL TO MODIFY</label>

          <select
            value={selectedId}
            onChange={(event) =>
              setSelectedId(event.target.value)
            }
          >
            {graph.nodes.length === 0 && (
              <option value="">
                No symbols available
              </option>
            )}

            {graph.nodes.map((node) => (
              <option
                key={node.id}
                value={node.id}
              >
                {node.label} — {node.file}
              </option>
            ))}
          </select>

        </div>

        <button
          className="blast-run-button"
          onClick={runSimulation}
          disabled={
            !graph.nodes.some(
              (node) => node.id === selectedId
            )
          }
        >
          <Zap size={17} />

          Simulate Change
        </button>

        <button
          className="blast-secondary-button"
          onClick={resetSimulation}
        >
          <RotateCcw size={16} />

          Reset
        </button>

      </section>

      {/* Main workspace */}

      <div className="blast-workspace">

        <section className="blast-graph-panel">

          <div className="blast-panel-heading">

            <div>
              <Activity size={17} />

              IMPACT PROPAGATION GRAPH
            </div>

            <span>
              {isPlaying
                ? "PROPAGATING..."
                : analysis
                  ? "SIMULATION READY"
                  : "AWAITING SIMULATION"}
            </span>

          </div>

          <div className="blast-graph">

            <ReactFlow
              key={runId}
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              fitView
              fitViewOptions={{
                padding: 0.25
              }}
              minZoom={0.15}
              maxZoom={2}
              nodesConnectable={false}
              onNodeClick={(_, node) =>
                setInspectedId(node.id)
              }
              proOptions={{
                hideAttribution: true
              }}
            >

              <Background
                color="#334155"
                gap={24}
                size={1}
              />

              <Controls />

              <MiniMap
                nodeColor={(node) =>
                  COLORS[node.data.category]
                }
                maskColor="rgba(0,0,0,0.5)"
                pannable
                zoomable
              />

            </ReactFlow>

          </div>

          {/* Graph legend */}

          <div className="blast-legend">

            <span>
              <i
                style={{
                  background: COLORS.selected
                }}
              />

              Change source
            </span>

            <span>
              <i
                style={{
                  background: COLORS.direct
                }}
              />

              Direct impact
            </span>

            <span>
              <i
                style={{
                  background: COLORS.indirect
                }}
              />

              Indirect impact
            </span>

            <span>
              <i
                style={{
                  background: COLORS.unaffected
                }}
              />

              Unaffected
            </span>

          </div>

        </section>

        {/* Impact inspector */}

        <aside className="blast-inspector">

          <span className="blast-eyebrow">
            IMPACT INTELLIGENCE
          </span>

          {analysis ? (
            <>
              <h2>
                {analysis.selectedNode.label}
              </h2>

              <p>
                Potential consequences of modifying
                this source symbol.
              </p>

              <div className="blast-score">

                <span>CODEBASE EXPOSURE</span>

                <strong>
                  {analysis.impactPercentage}%
                </strong>

                <div className="blast-progress">

                  <div
                    style={{
                      width:
                        `${analysis.impactPercentage}%`
                    }}
                  />

                </div>

                <small>
                  Percentage of other graph symbols
                  potentially affected
                </small>

              </div>

              <div className="blast-detail">
                <span>Affected lines of code</span>

                <strong>
                  {analysis.totalAffectedLOC}
                </strong>
              </div>

              <div className="blast-detail">
                <span>Maximum impact depth</span>

                <strong>
                  {analysis.maxDepth}
                </strong>
              </div>

              <div className="blast-detail">
                <span>High-complexity symbols</span>

                <strong>
                  {Array.isArray(
                    analysis.highComplexityModules
                  )
                    ? analysis.highComplexityModules.length
                    : analysis.highComplexityModules}
                </strong>
              </div>

              <div className="blast-detail">
                <span>Unaffected symbols</span>

                <strong>
                  {analysis.unaffectedNodes.length}
                </strong>
              </div>

              <div className="blast-detail">
                <span>Downstream dependencies</span>

                <strong>
                  {analysis.downstream.length}
                </strong>
              </div>

              <div className="blast-warning">

                <AlertTriangle size={19} />

                <p>
                  Review affected symbols and their
                  tests before applying changes.
                </p>

              </div>

            </>
          ) : (

            <div className="blast-empty">

              <Radar size={42} />

              <h3>Predict before you modify</h3>

              <p>
                Select a symbol and run a simulation
                to discover its potential blast radius.
              </p>

            </div>

          )}

          {/* Selected node details */}

          {inspectedNode && (

            <div className="blast-file-inspector">

              <span className="blast-eyebrow">
                FILE INSPECTOR
              </span>

              <h3>{inspectedNode.label}</h3>

              <code>{inspectedNode.file}</code>

              <p>{inspectedNode.description}</p>

              <div className="blast-detail">

                <span>Lines of code</span>

                <strong>
                  {inspectedNode.loc}
                </strong>

              </div>

              <div className="blast-detail">

                <span>Complexity</span>

                <strong>
                  {inspectedNode.complexity}
                </strong>

              </div>

              <div className="blast-detail">

                <span>Start line</span>

                <strong>
                  {inspectedNode.start_line || "—"}
                </strong>

              </div>

              <button
                className="blast-secondary-button"
                onClick={() =>
                  setSelectedId(inspectedNode.id)
                }
              >
                Select for simulation
              </button>

              <button
                className="blast-secondary-button"
                onClick={() =>
                  openSource(inspectedNode)
                }
                style={{ marginTop: 8 }}
              >
                <FileCode size={16} />

                Open in Code Explorer
              </button>

            </div>

          )}

        </aside>

      </div>

      {/* Animated propagation timeline */}

      {analysis && (

        <section className="blast-timeline-panel">

          <div className="blast-timeline-heading">

            <div>

              <span className="blast-eyebrow">
                BFS TRAVERSAL ENGINE
              </span>

              <h2>
                Impact Propagation Timeline
              </h2>

            </div>

            <div className="blast-playback">

              <button
                className="blast-secondary-button"
                onClick={togglePlayback}
              >
                <Play size={15} />

                {isPlaying
                  ? "Pause"
                  : currentDepth >= analysis.maxDepth
                    ? "Replay"
                    : "Resume"}

              </button>

              <select
                value={speed}
                onChange={(event) =>
                  setSpeed(
                    Number(event.target.value)
                  )
                }
              >
                <option value={0.5}>
                  0.5x
                </option>

                <option value={1}>
                  1x
                </option>

                <option value={2}>
                  2x
                </option>

              </select>

            </div>

          </div>

          <div className="blast-timeline">

            {timeline.map((step) => (

              <button
                key={step.depth}
                className={`blast-timeline-step ${
                  step.depth <= currentDepth
                    ? "blast-step-complete"
                    : ""
                } ${
                  step.depth === currentDepth
                    ? "blast-step-current"
                    : ""
                }`}
                onClick={() => {
                  setIsPlaying(false);
                  setCurrentDepth(step.depth);
                }}
              >

                <div className="blast-step-number">

                  {String(step.depth).padStart(
                    2,
                    "0"
                  )}

                </div>

                <span>
                  DEPTH {step.depth}
                </span>

                <strong>
                  {step.description}
                </strong>

                <small>
                  {step.nodes.length} symbol(s)
                </small>

              </button>

            ))}

          </div>

          <input
            className="blast-slider"
            type="range"
            min="0"
            max={analysis.maxDepth}
            value={currentDepth}
            disabled={analysis.maxDepth === 0}
            onChange={(event) => {
              setIsPlaying(false);

              setCurrentDepth(
                Number(event.target.value)
              );
            }}
          />

        </section>

      )}

      {/* Affected symbols table */}

      {analysis && (

        <section className="blast-table-panel">

          <span className="blast-eyebrow">
            DEPENDENCY ANALYSIS
          </span>

          <h2>
            Potentially Affected Symbols
          </h2>

          <div className="blast-table-scroll">

            <table className="blast-table">

              <thead>

                <tr>
                  <th>SYMBOL</th>
                  <th>IMPACT TYPE</th>
                  <th>DEPTH</th>
                  <th>LOC</th>
                  <th>COMPLEXITY</th>
                  <th>PROPAGATION PATH</th>
                </tr>

              </thead>

              <tbody>

                {analysis.upstream.map((item) => {

                  const node = graph.nodes.find(
                    (n) => n.id === item.id
                  );

                  if (!node) return null;

                  return (

                    <tr
                      key={item.id}
                      onClick={() =>
                        setInspectedId(item.id)
                      }
                    >

                      <td>

                        {node.label}

                        <small
                          style={{
                            display: "block",
                            opacity: 0.7
                          }}
                        >
                          {node.file}
                        </small>

                      </td>

                      <td>

                        <span
                          className={
                            item.depth === 1
                              ? "blast-tag-direct"
                              : "blast-tag-indirect"
                          }
                        >

                          {item.depth === 1
                            ? "DIRECT"
                            : "INDIRECT"}

                        </span>

                      </td>

                      <td>{item.depth}</td>

                      <td>{node.loc}</td>

                      <td>{node.complexity}</td>

                      <td>

                        {item.path
                          .map(
                            (id) =>
                              graph.nodes.find(
                                (n) => n.id === id
                              )?.label || id
                          )
                          .join(" → ")}

                      </td>

                    </tr>

                  );
                })}

                {analysis.upstream.length === 0 && (

                  <tr>

                    <td colSpan={6}>
                      No dependent symbols detected.
                    </td>

                  </tr>

                )}

              </tbody>

            </table>

          </div>

        </section>

      )}

      <footer className="blast-footer">

        STATIC DEPENDENCY ANALYSIS · POTENTIAL
        IMPACT, NOT GUARANTEED FAILURE

      </footer>

    </div>
  );
}