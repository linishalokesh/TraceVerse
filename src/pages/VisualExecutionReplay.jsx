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

const EMPTY_GRAPH = {
  nodes: [],
  edges: []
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
   EXECUTION GRAPH NORMALIZATION
========================================= */

function prepareExecutionGraph(graph) {
  const nodes = Array.isArray(graph.nodes)
    ? graph.nodes
    : [];

  const nodeIds = new Set(
    nodes.map((node) => node.id)
  );

  const edges = (
    Array.isArray(graph.edges)
      ? graph.edges
      : []
  ).filter(
    (edge) =>
      isCallEdge(edge) &&
      nodeIds.has(edge.source) &&
      nodeIds.has(edge.target)
  );

  return {
    ...graph,
    nodes,
    edges
  };
}

/* =========================================
   RECOMMENDED ENTRY SYMBOLS
========================================= */

function getEntryNodes(graph) {
  const outgoing = new Map();
  const incoming = new Map();

  graph.edges.forEach((edge) => {
    outgoing.set(
      edge.source,
      (outgoing.get(edge.source) || 0) + 1
    );

    incoming.set(
      edge.target,
      (incoming.get(edge.target) || 0) + 1
    );
  });

  function score(node) {
    let value = 0;

    const calls =
      outgoing.get(node.id) || 0;

    const callers =
      incoming.get(node.id) || 0;

    const type =
      node.type || node.kind;

    if (calls > 0) {
      value += 100;
    }

    if (node.tags?.includes("entrypoint")) {
      value += 50;
    }

    if (callers === 0) {
      value += 20;
    }

    if (
      ["function", "method", "procedure"]
        .includes(type)
    ) {
      value += 10;
    }

    if (
      /^(main|run|start|app|init)$/i.test(
        node.name || node.label || ""
      )
    ) {
      value += 15;
    }

    if (
      (node.label || node.name) === "(anonymous)"
    ) {
      value -= 5;
    }

    return value + Math.min(calls, 30);
  }

  return graph.nodes
    .filter((node) => {
      const type =
        node.type || node.kind;

      return (
        !node.nodeType &&
        Boolean(node.file) &&
        [
          "function",
          "method",
          "procedure",
          "module"
        ].includes(type) &&
        (
          !/\.sql$/i.test(node.file) ||
          type === "procedure"
        )
      );
    })
    .sort((a, b) => score(b) - score(a));
}

/* =========================================
   BUILD ADJACENCY MAP
========================================= */

function buildAdjacency(graph) {
  const adjacency = new Map();

  graph.edges.forEach((edge) => {
    if (!adjacency.has(edge.source)) {
      adjacency.set(edge.source, []);
    }

    adjacency
      .get(edge.source)
      .push(edge.target);
  });

  return adjacency;
}

/* =========================================
   REACHABLE SYMBOLS
========================================= */

function getReachableNodes(graph, startId) {
  if (!startId) return [];

  const adjacency = buildAdjacency(graph);

  const visited = new Set([startId]);

  const queue = [startId];

  let index = 0;

  while (index < queue.length) {
    const current = queue[index++];

    const neighbours =
      adjacency.get(current) || [];

    neighbours.forEach((target) => {
      if (!visited.has(target)) {
        visited.add(target);
        queue.push(target);
      }
    });
  }

  return graph.nodes.filter(
    (node) => visited.has(node.id)
  );
}

/* =========================================
   DEPENDENCY HIERARCHY
========================================= */

function getNodeDepths(graph, startId) {
  const adjacency = buildAdjacency(graph);

  const depths = new Map();

  if (!startId) return depths;

  const queue = [startId];

  depths.set(startId, 0);

  let index = 0;

  while (index < queue.length) {
    const current = queue[index++];

    const depth =
      depths.get(current) || 0;

    const targets =
      adjacency.get(current) || [];

    targets.forEach((target) => {
      if (!depths.has(target)) {
        depths.set(target, depth + 1);
        queue.push(target);
      }
    });
  }

  return depths;
}

/* =========================================
   CUSTOM EXECUTION NODE
========================================= */

function ExecutionNode({ data }) {
  const status =
    data.status || "pending";

  const label =
    data.label ||
    data.name ||
    data.id;

  return (
    <div
      className={`replay-node replay-node-${status}`}
      style={{
        "--replay-node-color":
          COLORS[status] || COLORS.pending
      }}
    >
      <Handle
        type="target"
        position={Position.Left}
      />

      <div className="replay-node-header">
        <FileCode size={16} />

        <span>
          {data.folder || "ROOT"}
        </span>
      </div>

      <strong title={label}>
        {label}
      </strong>

      <div className="replay-node-info">
        <span>
          {data.loc ?? data.metrics?.loc ?? 0} LOC
        </span>

        <span>
          CX{" "}
          {
            data.complexity ??
            data.metrics?.complexity ??
            0
          }
        </span>
      </div>

      <div className="replay-node-status">
        <i />

        {status.toUpperCase()}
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

function createNodes(
  graph,
  executionState,
  startId
) {
  const depths =
    getNodeDepths(graph, startId);

  const levelCounts = new Map();

  const levelPositions = new Map();

  graph.nodes.forEach((node) => {
    const depth =
      depths.get(node.id) ?? 0;

    levelCounts.set(
      depth,
      (levelCounts.get(depth) || 0) + 1
    );
  });

  return graph.nodes.map((node) => {
    const depth =
      depths.get(node.id) ?? 0;

    const position =
      levelPositions.get(depth) || 0;

    levelPositions.set(
      depth,
      position + 1
    );

    const count =
      levelCounts.get(depth) || 1;

    let status = "pending";

    if (
      executionState.visitedNodes.has(node.id)
    ) {
      status = "visited";
    }

    if (
      executionState.completedNodes.has(node.id)
    ) {
      status = "completed";
    }

    if (
      executionState.activeNode === node.id
    ) {
      status = "active";
    }

    if (
      executionState.failedNodes.has(node.id)
    ) {
      status = "failed";
    }

    return {
      id: node.id,

      type: "executionNode",

      position: {
        x: depth * 340,

        y:
          (
            position -
            (count - 1) / 2
          ) * 190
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

function createEdges(
  graph,
  executionState
) {
  return graph.edges.map((edge) => {
    const active =
      executionState.activeEdge === edge.id;

    const traversed =
      executionState.traversedEdges.has(
        edge.id
      );

    const failed =
      traversed &&
      executionState.failedNodes.has(
        edge.target
      );

    const color = failed
      ? COLORS.failed
      : active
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

        strokeWidth:
          active || failed ? 3 : 1.5,

        opacity:
          traversed || active ? 1 : 0.65
      },

      markerEnd: {
        type: MarkerType.ArrowClosed,
        color
      }
    };
  });
}

/* =========================================
   MAIN COMPONENT
========================================= */

export default function VisualExecutionReplay({
  graph = EMPTY_GRAPH
}) {
  const { navigateToLocation } = useGraph();

  const repositoryGraph =
    graph || EMPTY_GRAPH;

  /* FULL WINDOW VIEW */

  const [isFullscreen, setIsFullscreen] =
    useState(false);

  function toggleFullscreen() {
    setIsFullscreen(
      (previous) => !previous
    );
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
    () =>
      prepareExecutionGraph(
        repositoryGraph
      ),
    [repositoryGraph]
  );

  /* AVAILABLE ENTRY POINTS */

  const entryNodes = useMemo(
    () => getEntryNodes(executionGraph),
    [executionGraph]
  );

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

  const [executionError, setExecutionError] =
    useState("");

  /* RESET WHEN REPOSITORY CHANGES */

  useEffect(() => {
    setStartId(
      entryNodes[0]?.id || ""
    );

    setScenario("success");

    setEvents([]);

    setCurrentStep(-1);

    setIsPlaying(false);

    setInspectedId(null);

    setExecutionError("");
  }, [executionGraph, entryNodes]);

  /* REACHABLE FAILURE SCENARIOS */

  const reachableNodes = useMemo(
    () =>
      getReachableNodes(
        executionGraph,
        startId
      ),
    [executionGraph, startId]
  );

  /* DISPLAY ONLY REACHABLE SYMBOLS */

  const replayGraph = useMemo(() => {
    const reachableIds = new Set(
      reachableNodes.map(
        (node) => node.id
      )
    );

    return {
      ...executionGraph,

      nodes: reachableNodes,

      edges: executionGraph.edges.filter(
        (edge) =>
          reachableIds.has(edge.source) &&
          reachableIds.has(edge.target)
      )
    };
  }, [executionGraph, reachableNodes]);

  /* REPOSITORY DIAGNOSTICS */

  const hasDependencies =
    replayGraph.edges.some(
      (edge) => edge.source === startId
    );

  const totalRepositoryCalls =
    executionGraph.edges.length;

  const reachableCalls =
    replayGraph.edges.length;

  const outgoingCallCounts = useMemo(() => {
    const counts = new Map();

    executionGraph.edges.forEach((edge) => {
      counts.set(
        edge.source,
        (counts.get(edge.source) || 0) + 1
      );
    });

    return counts;
  }, [executionGraph]);

  const validScenario =
    scenario === "success" ||
    scenario === "failure" ||
    reachableNodes.some(
      (node) =>
        scenario === "fail:" + node.id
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
        replayGraph,
        executionState,
        startId
      ),
    [
      replayGraph,
      executionState,
      startId
    ]
  );

  const edges = useMemo(
    () =>
      createEdges(
        replayGraph,
        executionState
      ),
    [replayGraph, executionState]
  );

  const currentEvent =
    executionState.currentEvent;

  const inspectedNode =
    executionGraph.nodes.find(
      (node) =>
        node.id === (
          inspectedId ||
          executionState.activeNode ||
          currentEvent?.nodeId
        )
    );

  const progress = events.length
    ? Math.round(
        (
          (currentStep + 1) /
          events.length
        ) * 100
      )
    : 0;

  const finished =
    events.length > 0 &&
    currentStep === events.length - 1;

  const validEntry =
    entryNodes.some(
      (node) => node.id === startId
    );

  /* AUTOMATIC PLAYBACK */

  useEffect(() => {
    if (!isPlaying || !events.length) {
      return;
    }

    if (
      currentStep >= events.length - 1
    ) {
      setIsPlaying(false);
      return;
    }

    const timer = setTimeout(() => {
      if (
        currentStep + 1 >=
        events.length - 1
      ) {
        setIsPlaying(false);
      }

      setCurrentStep(
        (step) =>
          Math.min(
            step + 1,
            events.length - 1
          )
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

    setExecutionError("");

    setIsPlaying(false);

    try {
      const trace = generateExecutionTrace(
        replayGraph,
        startId,
        scenario
      );

      if (
        !Array.isArray(trace) ||
        trace.length === 0
      ) {
        setEvents([]);

        setCurrentStep(-1);

        setExecutionError(
          "No execution events could be generated for this symbol."
        );

        return;
      }

      setEvents(trace);

      setCurrentStep(0);

      setInspectedId(null);

      setIsPlaying(
        trace.length > 1
      );
    } catch (error) {
      console.error(
        "Execution simulation failed:",
        error
      );

      setEvents([]);

      setCurrentStep(-1);

      setIsPlaying(false);

      setExecutionError(
        error?.message ||
        "Unable to generate execution trace."
      );
    }
  }

  /* PLAY AND PAUSE */

  function togglePlayback() {
    if (!events.length) {
      startExecution();
      return;
    }

    if (finished) {
      setCurrentStep(0);

      setIsPlaying(
        events.length > 1
      );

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

    setExecutionError("");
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

  /* CHANGE ENTRY SYMBOL */

  function changeEntrySymbol(event) {
    setStartId(event.target.value);

    setScenario("success");

    resetExecution();
  }

  /* CHANGE EXECUTION SCENARIO */

  function changeScenario(event) {
    setScenario(event.target.value);

    resetExecution();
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
        isFullscreen
          ? "replay-fullscreen"
          : ""
      }`}
    >

      {/* PAGE HEADER */}

      <header className="replay-heading">

        <div>

          <span className="replay-eyebrow">
            TRACEVERSE / EXECUTION INTELLIGENCE
          </span>

          <h1>
            Live Execution Replay
          </h1>

          <p>
            Visualize simulated execution paths,
            dependency calls, conditional branches
            and failure propagation.
          </p>

        </div>

        <div className="replay-header-actions">

          <span className="replay-badge">

            <i />

            {repositoryGraph.repository?.isMock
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

          <span>
            EXECUTION EVENTS
          </span>

          <strong>
            {metrics.totalEvents}
          </strong>

        </div>

        <div className="replay-stat">

          <FileCode size={20} />

          <span>
            SYMBOLS EXPLORED
          </span>

          <strong>
            {metrics.modulesExecuted}
          </strong>

        </div>

        <div className="replay-stat">

          <GitBranch size={20} />

          <span>
            DEPENDENCY CALLS
          </span>

          <strong>
            {metrics.functionCalls}
          </strong>

        </div>

        <div className="replay-stat">

          <AlertTriangle size={20} />

          <span>
            ERROR EVENTS
          </span>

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

          <label>
            ENTRY SYMBOL
          </label>

          <select
            value={startId}
            disabled={!entryNodes.length}
            onChange={changeEntrySymbol}
          >

            {!entryNodes.length && (
              <option value="">
                No executable symbols available
              </option>
            )}

            {entryNodes.map((node, index) => {
              const calls =
                outgoingCallCounts.get(
                  node.id
                ) || 0;

              return (
                <option
                  key={node.id}
                  value={node.id}
                >

                  {node.label ||
                    node.name ||
                    node.id}

                  {" — "}

                  {node.file}

                  {` (${calls} calls)`}

                  {index === 0 && calls > 0
                    ? " — Recommended"
                    : ""}

                  {node.tags?.includes("entrypoint")
                    ? " [Entry point]"
                    : ""}

                </option>
              );
            })}

          </select>

        </div>

        <div className="replay-field">

          <label>
            EXECUTION SCENARIO
          </label>

          <select
            value={scenario}
            disabled={!validEntry}
            onChange={changeScenario}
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

                Fail at{" "}

                {node.label ||
                  node.name ||
                  node.id}

                {" · "}

                {node.file || "External symbol"}

                {node.start_line
                  ? `:${node.start_line}`
                  : ""}

              </option>

            ))}

          </select>

        </div>

        <button
          type="button"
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

      {/* REPOSITORY EXECUTION ANALYSIS */}

      <section
        style={{
          padding: "14px 16px",

          marginBottom: "14px",

          background: "var(--surface)",

          border: "1px solid var(--line)",

          borderRadius: "6px",

          fontSize: "12px",

          color: "var(--muted)"
        }}
      >

        <div
          style={{
            display: "flex",

            alignItems: "center",

            gap: "8px",

            color: "var(--accent)",

            fontFamily: "var(--mono)"
          }}
        >

          <Activity size={15} />

          REPOSITORY EXECUTION ANALYSIS

        </div>

        <div
          style={{
            display: "flex",

            flexWrap: "wrap",

            gap: "20px",

            marginTop: "12px"
          }}
        >

          <span>
            Repository symbols:{" "}

            <strong
              style={{
                color: "var(--ink)"
              }}
            >
              {executionGraph.nodes.length}
            </strong>
          </span>

          <span>
            Reachable symbols:{" "}

            <strong
              style={{
                color: "var(--ink)"
              }}
            >
              {reachableNodes.length}
            </strong>
          </span>

          <span>
            Reachable calls:{" "}

            <strong
              style={{
                color: reachableCalls
                  ? COLORS.completed
                  : "var(--muted)"
              }}
            >
              {reachableCalls}
            </strong>
          </span>

          <span>
            Repository calls:{" "}

            <strong
              style={{
                color: totalRepositoryCalls
                  ? COLORS.completed
                  : COLORS.failed
              }}
            >
              {totalRepositoryCalls}
            </strong>
          </span>

        </div>

        {/* NO ENTRY SYMBOL */}

        {!entryNodes.length && (

          <p
            style={{
              color: "#fbbf24",

              marginTop: "12px",

              marginBottom: 0
            }}
          >
            No supported executable entry symbols
            were detected in this repository.
          </p>

        )}

        {/* ISOLATED ENTRY SYMBOL */}

        {!hasDependencies &&
          startId &&
          totalRepositoryCalls > 0 && (

          <div
            style={{
              display: "flex",

              alignItems: "flex-start",

              gap: "8px",

              color: "#fbbf24",

              marginTop: "12px"
            }}
          >

            <AlertTriangle size={16} />

            <span>
              This entry symbol has no resolved
              outgoing calls. Select another
              entry symbol to explore a connected
              execution path.
            </span>

          </div>

        )}

        {/* NO REPOSITORY CALLS */}

        {totalRepositoryCalls === 0 && (

          <div
            style={{
              display: "flex",

              alignItems: "flex-start",

              gap: "8px",

              color: "#f87171",

              marginTop: "12px"
            }}
          >

            <AlertTriangle size={16} />

            <span>
              No resolved function calls were
              detected in this repository.
              Execution is limited by the
              available parser output.
            </span>

          </div>

        )}

        {/* EXECUTION ERROR */}

        {executionError && (

          <div
            style={{
              display: "flex",

              alignItems: "center",

              gap: "8px",

              color: COLORS.failed,

              marginTop: "12px"
            }}
          >

            <AlertTriangle size={16} />

            {executionError}

          </div>

        )}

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

            {nodes.length > 0 ? (

              <ReactFlow
                key={startId}
                nodes={nodes}
                edges={edges}
                nodeTypes={nodeTypes}
                colorMode="dark"
                fitView
                fitViewOptions={{
                  padding: 0.25
                }}
                minZoom={0.05}
                maxZoom={2}
                nodesDraggable={false}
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

            ) : (

              <div
                className="replay-empty"
                style={{
                  height: "100%",

                  display: "flex",

                  flexDirection: "column",

                  alignItems: "center",

                  justifyContent: "center"
                }}
              >

                <GitBranch size={40} />

                <h3>
                  No execution graph available
                </h3>

                <p>
                  Import a supported repository
                  and select an executable symbol.
                </p>

              </div>

            )}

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

                <span>
                  CURRENT EVENT
                </span>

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

                <span>
                  Call depth
                </span>

                <strong>
                  {currentEvent.depth || 0}
                </strong>

              </div>

              <div className="replay-detail">

                <span>
                  Maximum depth
                </span>

                <strong>
                  {metrics.maxDepth}
                </strong>

              </div>

              <div className="replay-detail">

                <span>
                  Control-flow events
                </span>

                <strong>
                  {metrics.conditions}
                </strong>

              </div>

              <div className="replay-detail">

                <span>
                  Source line
                </span>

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

              <h3>
                Ready to execute
              </h3>

              <p>
                Select an entry symbol and
                scenario to begin the execution
                simulation.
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
                {inspectedNode.label ||
                  inspectedNode.name ||
                  inspectedNode.id}
              </h3>

              <code>
                {inspectedNode.file ||
                  "External symbol"}
              </code>

              <p>
                {inspectedNode.description ||
                  inspectedNode.docstring ||
                  inspectedNode.signature ||
                  ""}
              </p>

              <div className="replay-detail">

                <span>
                  Symbol type
                </span>

                <strong>
                  {inspectedNode.type ||
                    inspectedNode.kind ||
                    "Unknown"}
                </strong>

              </div>

              <div className="replay-detail">

                <span>
                  Lines of code
                </span>

                <strong>
                  {
                    inspectedNode.loc ??
                    inspectedNode.metrics?.loc ??
                    0
                  }
                </strong>

              </div>

              <div className="replay-detail">

                <span>
                  Complexity
                </span>

                <strong>
                  {
                    inspectedNode.complexity ??
                    inspectedNode.metrics?.complexity ??
                    0
                  }
                </strong>

              </div>

              <div className="replay-detail">

                <span>
                  Start line
                </span>

                <strong>
                  {inspectedNode.start_line ||
                    "—"}
                </strong>

              </div>

              <div className="replay-detail">

                <span>
                  Outgoing calls
                </span>

                <strong>
                  {
                    outgoingCallCounts.get(
                      inspectedNode.id
                    ) || 0
                  }
                </strong>

              </div>

              {inspectedId && (

                <button
                  type="button"
                  className="replay-button"
                  onClick={() =>
                    setInspectedId(null)
                  }
                >

                  Follow active symbol

                </button>

              )}

              <button
                type="button"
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

            <h2>
              Execution Timeline
            </h2>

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
          max={
            Math.max(
              events.length - 1,
              0
            )
          }
          value={
            Math.max(currentStep, 0)
          }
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
            type="button"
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
            type="button"
            className="replay-play-button"
            onClick={togglePlayback}
            disabled={
              (!validEntry || !validScenario) &&
              !events.length
            }
            title={
              isPlaying ? "Pause" : "Play"
            }
            aria-label={
              isPlaying ? "Pause" : "Play"
            }
          >

            {isPlaying
              ? <Pause size={20} />
              : <Play size={20} />}

          </button>

          {/* NEXT EVENT */}

          <button
            type="button"
            className="replay-button"
            onClick={stepForward}
            disabled={
              !events.length || finished
            }
            title="Next event"
            aria-label="Next event"
          >

            <SkipForward size={17} />

          </button>

          {/* RESET */}

          <button
            type="button"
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

            <option value={3}>
              3x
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
                key={event.id || index}
                className={`replay-log replay-log-${event.type}`}
                role="button"
                tabIndex={0}
                onClick={() => {

                  setIsPlaying(false);

                  setCurrentStep(index);

                }}
                onKeyDown={(keyboardEvent) => {
                  if (
                    keyboardEvent.key === "Enter" ||
                    keyboardEvent.key === " "
                  ) {
                    keyboardEvent.preventDefault();

                    setIsPlaying(false);

                    setCurrentStep(index);
                  }
                }}
              >

                <span className="replay-log-index">

                  [
                  {String(index + 1).padStart(3, "0")}
                  ]

                </span>

                <span className="replay-log-type">

                  {event.type.toUpperCase()}

                </span>

                <span
                  style={{
                    paddingLeft:
                      `${
                        Math.min(
                          event.depth || 0,
                          12
                        ) * 12
                      }px`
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
            currentEvent?.success === true
              ? "replay-result-success"
              : "replay-result-error"
          }`}
        >

          {currentEvent?.success === true
            ? <CheckCircle size={28} />
            : <AlertTriangle size={28} />}

          <div>

            <h3>

              {currentEvent?.success === true
                ? "Simulation Completed Successfully"
                : "Simulated Execution Terminated"}

            </h3>

            <p>
              {currentEvent?.message}
            </p>

            <p>

              {metrics.modulesExecuted} symbols explored

              {" · "}

              {metrics.functionCalls} dependency calls

              {" · "}

              {metrics.errors} errors

            </p>

            {metrics.functionCalls === 0 &&
              currentEvent?.success === true && (

              <p
                style={{
                  color: "#fbbf24"
                }}
              >

                The selected symbol was explored,
                but no dependency calls were
                traversed.

              </p>

            )}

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