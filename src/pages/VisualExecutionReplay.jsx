import { useState, useEffect, useMemo } from "react";

import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  MarkerType,
  Handle,
  Position
} from "@xyflow/react";

import {
  Play,
  Pause,
  SkipForward,
  SkipBack,
  RotateCcw,
  Activity,
  Terminal,
  GitBranch,
  Clock,
  FileCode,
  AlertTriangle,
  CheckCircle,
  Zap,
  Maximize2,
  Minimize2
} from "lucide-react";

import {
  generateExecutionTrace,
  getExecutionState,
  getExecutionMetrics
} from "../utils/executionEngine";

import { useGraph } from "../context/useGraph";

import "@xyflow/react/dist/style.css";
import "./LiveReplay.css";

/* =========================================
   TRACEVERSE THEME
========================================= */

const COLORS = {
  pending: "#71717a",
  active: "#38bdf8",
  completed: "#34d399",
  failed: "#f87171",
  visited: "#b4a0d6"
};

/* =========================================
   CALL DEPENDENCIES
========================================= */

function isCallEdge(edge) {
  const type =
    edge.originalType ||
    edge.type ||
    edge.kind;

  return (
    !edge.uncertain &&
    ["call", "calls"].includes(type)
  );
}

/* =========================================
   CUSTOM EXECUTION NODE
========================================= */

function ExecutionNode({ data }) {
  return (
    <div
      className={`replay-node replay-node-${data.status}`}
      style={{
        "--replay-node-color": COLORS[data.status]
      }}
    >
      <Handle
        type="target"
        position={Position.Left}
      />

      <div className="replay-node-header">
        <FileCode size={16} />
        <span>{data.folder}</span>
      </div>

      <strong>{data.label}</strong>

      <div className="replay-node-info">
        <span>{data.loc} LOC</span>
        <span>CX {data.complexity}</span>
      </div>

      <div className="replay-node-status">
        <i />
        {data.status.toUpperCase()}
      </div>

      <Handle
        type="source"
        position={Position.Right}
      />
    </div>
  );
}

const nodeTypes = {
  executionNode: ExecutionNode
};

/* =========================================
   GENERATE GRAPH NODES
========================================= */

function createNodes(graph, executionState) {
  return graph.nodes.map((node, index) => {
    let status = "pending";

    if (executionState.visitedNodes.has(node.id)) {
      status = "visited";
    }

    if (executionState.completedNodes.has(node.id)) {
      status = "completed";
    }

    if (executionState.activeNode === node.id) {
      status = "active";
    }

    if (executionState.failedNodes.has(node.id)) {
      status = "failed";
    }

    return {
      id: node.id,
      type: "executionNode",

      position: {
        x: (index % 3) * 280,
        y: Math.floor(index / 3) * 185
      },

      data: {
        ...node,
        status
      },

      draggable: false
    };
  });
}

/* =========================================
   GENERATE GRAPH CONNECTIONS
========================================= */

function createEdges(graph, executionState) {
  return graph.edges.map((edge) => {
    const active =
      executionState.activeEdge === edge.id;

    const traversed =
      executionState.traversedEdges.has(edge.id);

    const color = active
      ? COLORS.active
      : traversed
        ? COLORS.completed
        : "#52525b";

    return {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      type: "smoothstep",
      animated: active,

      style: {
        stroke: color,
        strokeWidth: active ? 3 : 1.5,
        opacity: traversed || active ? 1 : 0.45
      },

      markerEnd: {
        type: MarkerType.ArrowClosed,
        color
      }
    };
  });
}

/* =========================================
   REACHABLE SYMBOLS
========================================= */

function getReachableNodes(graph, startId) {
  const visited = new Set();
  const adjacency = new Map();

  graph.edges.forEach((edge) => {
    if (!adjacency.has(edge.source)) {
      adjacency.set(edge.source, []);
    }

    adjacency.get(edge.source).push(edge.target);
  });

  const queue = startId ? [startId] : [];

  let index = 0;

  while (index < queue.length) {
    const current = queue[index++];

    if (visited.has(current)) {
      continue;
    }

    visited.add(current);

    const neighbours =
      adjacency.get(current) || [];

    neighbours.forEach((target) => {
      if (!visited.has(target)) {
        queue.push(target);
      }
    });
  }

  return graph.nodes.filter(
    (node) => visited.has(node.id)
  );
}

/* =========================================
   MAIN COMPONENT
========================================= */

export default function VisualExecutionReplay({
  graph
}) {
  const { navigateToLocation } = useGraph();

  /* FULL WINDOW VIEW */

  const [isFullscreen, setIsFullscreen] =
    useState(false);

  function toggleFullscreen() {
    setIsFullscreen((previous) => !previous);
  }

  useEffect(() => {
    if (!isFullscreen) return;

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setIsFullscreen(false);
      }
    }

    window.addEventListener(
      "keydown",
      handleKeyDown
    );

    return () => {
      window.removeEventListener(
        "keydown",
        handleKeyDown
      );
    };
  }, [isFullscreen]);

  /* RESOLVED EXECUTION GRAPH */

  const executionGraph = useMemo(
    () => ({
      ...graph,
      edges: graph.edges.filter(isCallEdge)
    }),
    [graph]
  );

  /* AVAILABLE ENTRY POINTS */

  const entryNodes = useMemo(() => {
    return graph.nodes
      .filter(
        (node) =>
          !node.nodeType &&
          node.file &&
          [
            "function",
            "method",
            "procedure",
            "module"
          ].includes(node.type || node.kind)
      )
      .sort((a, b) => {
        const aEntry =
          a.tags?.includes("entrypoint") ? 1 : 0;

        const bEntry =
          b.tags?.includes("entrypoint") ? 1 : 0;

        return bEntry - aEntry;
      });
  }, [graph]);

  /* EXECUTION STATE */

  const [startId, setStartId] = useState(
    entryNodes[0]?.id || ""
  );

  const [scenario, setScenario] =
    useState("success");

  const [events, setEvents] =
    useState([]);

  const [currentStep, setCurrentStep] =
    useState(-1);

  const [isPlaying, setIsPlaying] =
    useState(false);

  const [speed, setSpeed] =
    useState(1);

  const [inspectedId, setInspectedId] =
    useState(null);

  /* RESET WHEN REPOSITORY CHANGES */

  useEffect(() => {
    setStartId(entryNodes[0]?.id || "");
    setScenario("success");
    setEvents([]);
    setCurrentStep(-1);
    setIsPlaying(false);
    setInspectedId(null);
  }, [graph, entryNodes]);

  /* REACHABLE FAILURE SCENARIOS */

  const reachableNodes = useMemo(
    () =>
      getReachableNodes(
        executionGraph,
        startId
      ),
    [executionGraph, startId]
  );

  const validScenario =
    scenario === "success" ||
    scenario === "failure" ||
    reachableNodes.some(
      (node) => scenario === "fail:" + node.id
    );

  /* EXECUTION STATE CALCULATION */

  const executionState = useMemo(
    () =>
      getExecutionState(
        events,
        currentStep
      ),
    [events, currentStep]
  );

  /* EXECUTION METRICS */

  const metrics = useMemo(
    () =>
      getExecutionMetrics(
        executionState.visibleEvents
      ),
    [executionState]
  );

  /* GRAPH NODES AND EDGES */

  const nodes = useMemo(
    () =>
      createNodes(
        executionGraph,
        executionState
      ),
    [executionGraph, executionState]
  );

  const edges = useMemo(
    () =>
      createEdges(
        executionGraph,
        executionState
      ),
    [executionGraph, executionState]
  );

  const currentEvent =
    executionState.currentEvent;

  const inspectedNode = graph.nodes.find(
    (node) =>
      node.id === (
        inspectedId ||
        executionState.activeNode
      )
  );

  const progress = events.length
    ? Math.round(
        ((currentStep + 1) / events.length) * 100
      )
    : 0;

  const finished =
    events.length > 0 &&
    currentStep === events.length - 1;

  const validEntry = entryNodes.some(
    (node) => node.id === startId
  );

  /* AUTOMATIC PLAYBACK */

  useEffect(() => {
    if (!isPlaying || !events.length) {
      return;
    }

    if (currentStep >= events.length - 1) {
      return;
    }

    const timer = setTimeout(() => {
      if (currentStep + 1 >= events.length - 1) {
        setIsPlaying(false);
      }

      setCurrentStep(
        (step) => step + 1
      );
    }, 650 / speed);

    return () => clearTimeout(timer);
  }, [
    isPlaying,
    currentStep,
    events,
    speed
  ]);

  /* START EXECUTION */

  function startExecution() {
    if (!validEntry || !validScenario) {
      return;
    }

    const trace = generateExecutionTrace(
      executionGraph,
      startId,
      scenario
    );

    setEvents(trace);

    setCurrentStep(
      trace.length ? 0 : -1
    );

    setInspectedId(null);

    setIsPlaying(
      trace.length > 1
    );
  }

  /* PLAY AND PAUSE */

  function togglePlayback() {
    if (!events.length) {
      startExecution();
      return;
    }

    if (finished) {
      setCurrentStep(0);
      setIsPlaying(events.length > 1);
      return;
    }

    setIsPlaying(
      (playing) => !playing
    );
  }

  /* RESET EXECUTION */

  function resetExecution() {
    setIsPlaying(false);
    setEvents([]);
    setCurrentStep(-1);
    setInspectedId(null);
  }

  /* NEXT EVENT */

  function stepForward() {
    if (!events.length) return;

    setIsPlaying(false);

    setCurrentStep((step) =>
      Math.min(
        step + 1,
        events.length - 1
      )
    );
  }

  /* PREVIOUS EVENT */

  function stepBackward() {
    if (!events.length) return;

    setIsPlaying(false);

    setCurrentStep((step) =>
      Math.max(step - 1, 0)
    );
  }

  /* OPEN ACTUAL SOURCE CODE */

  function openSource(node) {
    if (!node?.file) return;

    const line =
      currentEvent?.nodeId === node.id
        ? currentEvent.line ||
          node.start_line ||
          1
        : node.start_line || 1;

    setIsFullscreen(false);

    navigateToLocation(
      node.file,
      line,
      node.id
    );
  }

  /* =========================================
     USER INTERFACE
  ========================================= */

  return (
    <div
      className={`replay-page ${
        isFullscreen ? "replay-fullscreen" : ""
      }`}
    >

      {/* PAGE HEADER */}

      <header className="replay-heading">

        <div>

          <span className="replay-eyebrow">
            TRACEVERSE / EXECUTION INTELLIGENCE
          </span>

          <h1>Live Execution Replay</h1>

          <p>
            Visualize simulated execution paths,
            dependency calls, conditional branches
            and failure propagation.
          </p>

        </div>

        <div className="replay-header-actions">

          <span className="replay-badge">

            <i />

            {graph.repository?.isMock
              ? "SAMPLE SIMULATION"
              : "REPOSITORY SIMULATION"}

          </span>

          <button
            type="button"
            className="replay-fullscreen-button"
            onClick={toggleFullscreen}
            aria-pressed={isFullscreen}
            title={
              isFullscreen
                ? "Exit Full Window (Esc)"
                : "Open Full Window View"
            }
          >

            {isFullscreen
              ? <Minimize2 size={15} />
              : <Maximize2 size={15} />}

            {isFullscreen
              ? "Exit Full Window"
              : "Full Window View"}

          </button>

        </div>

      </header>

      {/* STATISTICS */}

      <div className="replay-stats">

        <div className="replay-stat">

          <Activity size={20} />

          <span>EXECUTION EVENTS</span>

          <strong>
            {metrics.totalEvents}
          </strong>

        </div>

        <div className="replay-stat">

          <FileCode size={20} />

          <span>SYMBOLS EXPLORED</span>

          <strong>
            {metrics.modulesExecuted}
          </strong>

        </div>

        <div className="replay-stat">

          <GitBranch size={20} />

          <span>DEPENDENCY CALLS</span>

          <strong>
            {metrics.functionCalls}
          </strong>

        </div>

        <div className="replay-stat">

          <AlertTriangle size={20} />

          <span>ERROR EVENTS</span>

          <strong
            style={{
              color: metrics.errors
                ? COLORS.failed
                : COLORS.completed
            }}
          >
            {metrics.errors}
          </strong>

        </div>

      </div>

      {/* EXECUTION CONFIGURATION */}

      <section className="replay-config">

        <div className="replay-field">

          <label>ENTRY SYMBOL</label>

          <select
            value={startId}
            disabled={!entryNodes.length}
            onChange={(event) => {
              setStartId(event.target.value);
              setScenario("success");
              resetExecution();
            }}
          >

            {!entryNodes.length && (
              <option value="">
                No entry points available
              </option>
            )}

            {entryNodes.map((node) => (

              <option
                key={node.id}
                value={node.id}
              >

                {node.label} — {node.file}

                {node.tags?.includes("entrypoint")
                  ? " (Entry point)"
                  : ""}

              </option>

            ))}

          </select>

        </div>

        <div className="replay-field">

          <label>EXECUTION SCENARIO</label>

          <select
            value={scenario}
            disabled={!validEntry}
            onChange={(event) => {
              setScenario(event.target.value);
              resetExecution();
            }}
          >

            <option value="success">
              Successful execution
            </option>

            <option value="failure">
              Simulated entry-point failure
            </option>

            {reachableNodes.map((node) => (

              <option
                key={node.id}
                value={"fail:" + node.id}
              >

                Fail at {node.label || node.name}
                {" · "}
                {node.file}:{node.start_line}

              </option>

            ))}

          </select>

        </div>

        <button
          className="replay-primary-button"
          onClick={startExecution}
          disabled={
            !validEntry ||
            !validScenario
          }
        >

          <Zap size={17} />

          Start Execution

        </button>

      </section>

      {/* EXECUTION WORKSPACE */}

      <div className="replay-workspace">

        <section className="replay-graph-panel">

          <div className="replay-panel-heading">

            <div>

              <Activity size={17} />

              EXECUTION FLOW GRAPH

            </div>

            <span
              className={
                isPlaying
                  ? "replay-running"
                  : ""
              }
            >

              {isPlaying
                ? "EXECUTING..."
                : finished
                  ? "FINISHED"
                  : events.length
                    ? "PAUSED"
                    : "READY"}

            </span>

          </div>

          {/* REACT FLOW GRAPH */}

          <div className="replay-graph">

            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              colorMode="dark"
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
                color="#35353b"
                gap={22}
                size={1}
              />

              <Controls />

              <MiniMap
                nodeColor={(node) =>
                  COLORS[node.data.status] ||
                  COLORS.pending
                }
                maskColor="rgba(0, 0, 0, 0.5)"
                pannable
                zoomable
              />

            </ReactFlow>

          </div>

          {/* GRAPH LEGEND */}

          <div className="replay-legend">

            {Object.entries(COLORS).map(
              ([status, color]) => (

                <span key={status}>

                  <i
                    style={{
                      background: color
                    }}
                  />

                  {status}

                </span>

              )
            )}

          </div>

        </section>

        {/* EXECUTION INSPECTOR */}

        <aside className="replay-inspector">

          <span className="replay-eyebrow">
            EXECUTION INSPECTOR
          </span>

          {currentEvent ? (

            <>

              <div className="replay-event-card">

                <span>CURRENT EVENT</span>

                <h3>
                  {currentEvent.type.toUpperCase()}
                </h3>

                <p>
                  {currentEvent.message}
                </p>

                <small>

                  Event {currentStep + 1}
                  {" of "}
                  {events.length}

                </small>

              </div>

              <div className="replay-detail">

                <span>Call depth</span>

                <strong>
                  {currentEvent.depth || 0}
                </strong>

              </div>

              <div className="replay-detail">

                <span>Maximum depth</span>

                <strong>
                  {metrics.maxDepth}
                </strong>

              </div>

              <div className="replay-detail">

                <span>Control-flow events</span>

                <strong>
                  {metrics.conditions}
                </strong>

              </div>

              <div className="replay-detail">

                <span>Source line</span>

                <strong>
                  {currentEvent.line || "—"}
                </strong>

              </div>

              {currentEvent.type === "condition" && (

                <div
                  className={`replay-condition ${
                    currentEvent.condition === true
                      ? "condition-true"
                      : currentEvent.condition === false
                        ? "condition-false"
                        : ""
                  }`}
                >

                  CONDITION:{" "}

                  {currentEvent.condition === true
                    ? "TRUE"
                    : currentEvent.condition === false
                      ? "FALSE"
                      : "NOT EVALUATED"}

                  {currentEvent.conditionText && (

                    <p>
                      {currentEvent.conditionText}
                    </p>

                  )}

                </div>

              )}

            </>

          ) : (

            <div className="replay-empty">

              <Activity size={42} />

              <h3>Ready to execute</h3>

              <p>
                Select an entry symbol and scenario
                to begin the execution simulation.
              </p>

            </div>

          )}

          {/* SELECTED SYMBOL DETAILS */}

          {inspectedNode && (

            <div className="replay-file">

              <span className="replay-eyebrow">
                SYMBOL DETAILS
              </span>

              <h3>
                {inspectedNode.label}
              </h3>

              <code>
                {inspectedNode.file ||
                  "External symbol"}
              </code>

              <p>
                {inspectedNode.description}
              </p>

              <div className="replay-detail">

                <span>Symbol type</span>

                <strong>
                  {inspectedNode.type ||
                    inspectedNode.kind}
                </strong>

              </div>

              <div className="replay-detail">

                <span>Lines of code</span>

                <strong>
                  {inspectedNode.loc}
                </strong>

              </div>

              <div className="replay-detail">

                <span>Complexity</span>

                <strong>
                  {inspectedNode.complexity}
                </strong>

              </div>

              <div className="replay-detail">

                <span>Start line</span>

                <strong>
                  {inspectedNode.start_line || "—"}
                </strong>

              </div>

              {inspectedId && (

                <button
                  className="replay-button"
                  onClick={() =>
                    setInspectedId(null)
                  }
                >

                  Follow active symbol

                </button>

              )}

              <button
                className="replay-button"
                disabled={!inspectedNode.file}
                onClick={() =>
                  openSource(inspectedNode)
                }
                style={{
                  marginTop: 8
                }}
              >

                <FileCode size={16} />

                Open in Studio

              </button>

            </div>

          )}

        </aside>

      </div>

      {/* EXECUTION TIMELINE */}

      <section className="replay-playback-panel">

        <div className="replay-playback-heading">

          <div>

            <span className="replay-eyebrow">
              TIME TRAVEL DEBUGGER
            </span>

            <h2>Execution Timeline</h2>

          </div>

          <strong>
            {progress}%
          </strong>

        </div>

        <div className="replay-progress">

          <div
            style={{
              width: `${progress}%`
            }}
          />

        </div>

        <input
          className="replay-slider"
          type="range"
          min="0"
          max={Math.max(events.length - 1, 0)}
          value={Math.max(currentStep, 0)}
          disabled={!events.length}
          aria-label="Execution timeline"
          onChange={(event) => {

            setIsPlaying(false);

            setCurrentStep(
              Number(event.target.value)
            );

          }}
        />

        <div className="replay-playback-controls">

          {/* PREVIOUS EVENT */}

          <button
            className="replay-button"
            onClick={stepBackward}
            disabled={currentStep <= 0}
            title="Previous event"
            aria-label="Previous event"
          >

            <SkipBack size={17} />

          </button>

          {/* PLAY / PAUSE */}

          <button
            className="replay-play-button"
            onClick={togglePlayback}
            disabled={
              (!validEntry || !validScenario) &&
              !events.length
            }
            title={isPlaying ? "Pause" : "Play"}
            aria-label={isPlaying ? "Pause" : "Play"}
          >

            {isPlaying
              ? <Pause size={20} />
              : <Play size={20} />}

          </button>

          {/* NEXT EVENT */}

          <button
            className="replay-button"
            onClick={stepForward}
            disabled={!events.length || finished}
            title="Next event"
            aria-label="Next event"
          >

            <SkipForward size={17} />

          </button>

          {/* RESET */}

          <button
            className="replay-button"
            onClick={resetExecution}
            title="Reset execution"
            aria-label="Reset execution"
          >

            <RotateCcw size={17} />

          </button>

          {/* PLAYBACK SPEED */}

          <select
            value={speed}
            aria-label="Playback speed"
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

            <option value={4}>
              4x
            </option>

          </select>

          <span className="replay-step-count">

            <Clock size={15} />

            {Math.max(currentStep + 1, 0)}

            {" / "}

            {events.length} events

          </span>

        </div>

      </section>

      {/* EXECUTION EVENT CONSOLE */}

      <section className="replay-console">

        <div className="replay-console-heading">

          <div>

            <Terminal size={18} />

            EXECUTION EVENT CONSOLE

          </div>

          <span>

            {executionState.visibleEvents.length}
            {" EVENTS"}

          </span>

        </div>

        <div className="replay-console-body">

          {!events.length && (

            <p className="replay-console-placeholder">

              Waiting for execution simulation...

            </p>

          )}

          {executionState.visibleEvents.map(
            (event, index) => (

              <div
                key={event.id}
                className={`replay-log replay-log-${event.type}`}
                onClick={() => {

                  setIsPlaying(false);

                  setCurrentStep(index);

                }}
              >

                <span className="replay-log-index">

                  [{String(index + 1).padStart(3, "0")}]

                </span>

                <span className="replay-log-type">

                  {event.type.toUpperCase()}

                </span>

                <span
                  style={{
                    paddingLeft:
                      `${(event.depth || 0) * 12}px`
                  }}
                >

                  {event.message}

                  {event.line
                    ? ` [Line ${event.line}]`
                    : ""}

                </span>

              </div>

            )
          )}

        </div>

      </section>

      {/* FINAL EXECUTION RESULT */}

      {finished && (

        <section
          className={`replay-result ${
            currentEvent?.success
              ? "replay-result-success"
              : "replay-result-error"
          }`}
        >

          {currentEvent?.success
            ? <CheckCircle size={28} />
            : <AlertTriangle size={28} />}

          <div>

            <h3>

              {currentEvent?.success
                ? "Simulation Completed Successfully"
                : "Simulated Execution Terminated"}

            </h3>

            <p>
              {currentEvent?.message}
            </p>

          </div>

        </section>

      )}

      {/* FOOTER */}

      <footer className="replay-footer">

        STATIC GRAPH SIMULATION · NOT AN ACTUAL
        RUNTIME EXECUTION TRACE

      </footer>

    </div>
  );
}