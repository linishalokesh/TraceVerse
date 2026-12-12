import CityLabel from "./CityLabel";
import {
  useState,
  useEffect,
  useMemo,
  useRef,
  useCallback
} from "react";

import { Canvas, useFrame } from "@react-three/fiber";

import {
  OrbitControls,
  Grid,
  Line,

  GizmoHelper,
  GizmoViewport
} from "@react-three/drei";

import {
  Box,
  Layers3,
  Radar,
  Play,
  RotateCcw,
  Network,
  Activity,
  Maximize2,
  Minimize2
} from "lucide-react";

import * as THREE from "three";

import Building from "./Building.jsx";
import { getComplexityColor } from "./complexityColor";

import CameraController from "./CameraController.jsx";
import ExecutionReplay from "./ExecutionReplay.jsx";
import SourceCodePanel from "./SourceCodePanel.jsx";

import { analyzeImpact } from "../../utils/graphAnalysis.js";
import { useGraph } from "../../context/useGraph.js";

import "./CodeCity.css";

// ======================================================
// COLORS
// ======================================================

const COLORS = {
  low: "#22c55e",
  medium: "#f59e0b",
  high: "#ef4444",
  direct: "#f97316",
  indirect: "#eab308",
  active: "#38bdf8",
  pending: "#52525b",
  dependency: "#c47b82",
  impact: "#ff3355",
  packet: "#fde047"
};

// ======================================================
// GRAPH HELPERS
// ======================================================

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

function isVisibleSymbol(node) {
  const type = node.type || node.kind;

  return (
    Boolean(node.file) &&
    !node.nodeType &&
    ["module", "function", "method", "procedure", "class"]
      .includes(type)
  );
}

// ======================================================
// CITY LAYOUT
// ======================================================

function generateLayout(nodes) {
  const folders = new Map();

  nodes.forEach((node) => {
    const folder = node.folder || "root";

    if (!folders.has(folder)) {
      folders.set(folder, []);
    }

    folders.get(folder).push(node);
  });

  const positions = Object.create(null);
  const districts = [];

  const maxColumns = Math.max(
    1,
    ...Array.from(folders.values()).map(
      (items) =>
        Math.ceil(Math.sqrt(items.length))
    )
  );

  const spacing = Math.max(
    14,
    maxColumns * 3.5 + 6
  );

  const districtColumns = Math.max(
    1,
    Math.ceil(Math.sqrt(folders.size))
  );

  const districtRows = Math.max(
    1,
    Math.ceil(folders.size / districtColumns)
  );

  Array.from(folders.entries()).forEach(
    ([folder, items], districtIndex) => {

      const columns = Math.ceil(
        Math.sqrt(items.length)
      );

      const rows = Math.ceil(
        items.length / columns
      );

      const districtX =
        (districtIndex % districtColumns) *
          spacing -
        ((districtColumns - 1) * spacing) / 2;

      const districtZ =
        Math.floor(
          districtIndex / districtColumns
        ) *
          spacing -
        ((districtRows - 1) * spacing) / 2;

      items.forEach((node, index) => {
        const x =
          districtX +
          (index % columns) * 3.5 -
          ((columns - 1) * 3.5) / 2;

        const z =
          districtZ +
          Math.floor(index / columns) * 3.5 -
          ((rows - 1) * 3.5) / 2;

        positions[node.id] = [x, 0, z];
      });

      districts.push({
        name: folder,

        position: [
          districtX,
          -0.08,
          districtZ
        ],

        width: Math.max(
          7,
          columns * 3.5 + 2
        ),

        depth: Math.max(
          7,
          rows * 3.5 + 2
        )
      });
    }
  );

  return {
    positions,
    districts
  };
}

// ======================================================
// EXECUTION STATUS
// ======================================================

function getExecutionStatus(nodeId, frame) {
  if (!frame) return null;

  if (frame.failed?.includes(nodeId)) {
    return "failed";
  }

  if (frame.activeNodeId === nodeId) {
    return "active";
  }

  if (frame.visited?.includes(nodeId)) {
    return "visited";
  }

  return "pending";
}

function getStatusColor(status) {
  switch (status) {
    case "active":
      return COLORS.active;

    case "visited":
      return COLORS.low;

    case "failed":
      return COLORS.high;

    default:
      return COLORS.pending;
  }
}

// ======================================================
// ANIMATED DATA PACKET
// ======================================================

function DataPacket({ start, end }) {
  const packetRef = useRef();

  const progress = useRef(0);

  const startVector = useMemo(
    () => new THREE.Vector3(...start),
    [start]
  );

  const endVector = useMemo(
    () => new THREE.Vector3(...end),
    [end]
  );

  useFrame((_, delta) => {
    if (!packetRef.current) return;

    progress.current =
      (progress.current + delta * 0.9) % 1;

    packetRef.current.position.lerpVectors(
      startVector,
      endVector,
      progress.current
    );
  });

  return (
    <mesh
      ref={packetRef}
      position={start}
    >

      <sphereGeometry
        args={[0.15, 16, 16]}
      />

      <meshStandardMaterial
        color={COLORS.packet}
        emissive={COLORS.packet}
        emissiveIntensity={2}
      />

    </mesh>
  );
}

// ======================================================
// DEPENDENCY ROAD
// ======================================================

function DependencyRoad({
  start,
  end,
  active,
  replay,
  executionMode
}) {
  if (!start || !end) return null;

  const startPoint = [
    start[0],
    0.2,
    start[2]
  ];

  const endPoint = [
    end[0],
    0.2,
    end[2]
  ];

  const color = active
    ? executionMode
      ? COLORS.low
      : COLORS.impact
    : COLORS.dependency;

  return (
    <group>

      <Line
        points={[startPoint, endPoint]}
        color={color}
        lineWidth={active ? 4 : 1.5}
        transparent
        opacity={active ? 1 : 0.35}
      />

      {replay && (

        <DataPacket
          start={startPoint}
          end={endPoint}
        />

      )}

    </group>
  );
}

// ======================================================
// DISTRICT PLATFORM
// ======================================================

function District({ district }) {
  return (
    <group position={district.position}>

      <mesh receiveShadow>

        <boxGeometry
          args={[
            district.width,
            0.15,
            district.depth
          ]}
        />

        <meshStandardMaterial
          color="#252529"
          transparent
          opacity={0.8}
        />

      </mesh>

      <CityLabel position={[0, 0.25, district.depth / 2 + 0.4]}
        distanceFactor={15} text={district.name.toUpperCase()} />

    </group>
  );
}

// ======================================================
// THREE.JS CITY SCENE
// ======================================================

function CityScene({
  graph,
  selectedId,
  onSelect,
  impacted,
  replay,
  colorMode,
  showConnections,
  focusId,
  focusKey,
  executionFrame,
  analysis
}) {

  const { positions, districts } = useMemo(
    () => generateLayout(graph.nodes),
    [graph.nodes]
  );

  const focusNode = graph.nodes.find(
    (node) => node.id === focusId
  );

  const relatedNodes = new Set([
    selectedId,
    ...impacted
  ]);

  // Highlight only actual BFS propagation paths

  const impactEdges = useMemo(() => {
    const pairs = new Set();

    if (!analysis) return pairs;

    analysis.upstream.forEach((item) => {
      const path = item.path || [];

      for (
        let index = 1;
        index < path.length;
        index++
      ) {
        pairs.add(
          JSON.stringify([
            path[index],
            path[index - 1]
          ])
        );
      }
    });

    return pairs;
  }, [analysis]);

  return (
    <>

      <color
        attach="background"
        args={["#101012"]}
      />

      <fog
        attach="fog"
        args={["#101012", 65, 180]}
      />

      <ambientLight intensity={1.6} />

      <directionalLight
        position={[15, 25, 15]}
        intensity={2}
        castShadow
      />

      <pointLight
        position={[-15, 12, -10]}
        color="#c47b82"
        intensity={15}
      />

      <Grid
        position={[0, -0.2, 0]}
        args={[200, 200]}
        cellSize={1}
        cellThickness={0.5}
        cellColor="#27272c"
        sectionSize={5}
        sectionThickness={1}
        sectionColor="#414148"
        fadeDistance={100}
        fadeStrength={1}
        infiniteGrid
      />

      {districts.map((district) => (

        <District
          key={district.name}
          district={district}
        />

      ))}

      {/* Resolved call dependency roads */}

      {showConnections &&
        graph.edges.map((edge) => {

          const active = executionFrame
            ? executionFrame.activeEdgeId === edge.id
            : analysis
              ? impactEdges.has(
                  JSON.stringify([
                    edge.source,
                    edge.target
                  ])
                ) &&
                relatedNodes.has(edge.source) &&
                relatedNodes.has(edge.target)
              : relatedNodes.has(edge.source) &&
                relatedNodes.has(edge.target);

          return (
            <DependencyRoad
              key={edge.id}
              start={positions[edge.source]}
              end={positions[edge.target]}
              active={active}
              executionMode={
                Boolean(executionFrame)
              }
              replay={
                executionFrame
                  ? active
                  : replay
              }
            />
          );
        })}

      {/* Repository symbol buildings */}

      {graph.nodes.map((node) => (

        <Building
          key={node.id}
          node={node}
          position={positions[node.id]}

          selected={
            executionFrame
              ? executionFrame.activeNodeId === node.id
              : selectedId === node.id
          }

          impacted={
            executionFrame
              ? executionFrame.failed?.includes(node.id)
              : impacted.includes(node.id)
          }

          executionStatus={
            getExecutionStatus(
              node.id,
              executionFrame
            )
          }

          colorMode={colorMode}

          onSelect={() =>
            onSelect(node.id)
          }
        />

      ))}

      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.08}
        minDistance={5}
        maxDistance={250}
        maxPolarAngle={Math.PI / 2.05}
        target={[0, 2, 0]}
      />

      <CameraController

        focusPosition={
          focusNode
            ? positions[focusNode.id]
            : null
        }

        buildingHeight={
          focusNode
            ? Math.max(
                1,
                (focusNode.loc || 0) / 45
              )
            : 4
        }

        resetKey={focusKey}

        enabled
      />

      <GizmoHelper
        alignment="bottom-right"
        margin={[80, 80]}
      >

        <GizmoViewport
          axisColors={[
            "#ef4444",
            "#22c55e",
            "#38bdf8"
          ]}
          labelColor="white"
        />

      </GizmoHelper>

    </>
  );
}

// ======================================================
// REUSABLE UI COMPONENTS
// ======================================================

function Metric({ icon: Icon, label, value }) {
  return (
    <div className="city-stat-card">

      <div className="city-stat-icon">

        <Icon size={19} />

      </div>

      <div>

        <span>{label}</span>

        <h3>{value}</h3>

      </div>

    </div>
  );
}

function Detail({ label, value, color }) {
  return (
    <div className="city-detail-row">

      <span>{label}</span>

      <strong style={{ color }}>
        {value}
      </strong>

    </div>
  );
}

function LegendItem({ color, label }) {
  return (
    <div className="city-legend-item">

      <span
        style={{
          backgroundColor: color
        }}
      />

      {label}

    </div>
  );
}

// ======================================================
// MAIN CODE CITY COMPONENT
// ======================================================

export default function CodeCity() {

  const cityRef = useRef(null);

  const [isFullscreen, setIsFullscreen] =
    useState(false);

  const toggleFullscreen = useCallback(async () => {
    const element = cityRef.current;

    if (!element) return;

    if (document.fullscreenElement === element) {
      await document.exitFullscreen();
      setIsFullscreen(false);
      return;
    }

    if (isFullscreen) {
      setIsFullscreen(false);
      return;
    }

    try {
      if (element.requestFullscreen) {
        await element.requestFullscreen();
      }
    } catch {
      // Use expanded window mode if fullscreen is unavailable.
    }

    setIsFullscreen(true);
  }, [isFullscreen]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(
        document.fullscreenElement === cityRef.current
      );
    };

    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setIsFullscreen(false);
      }
    };

    document.addEventListener(
      "fullscreenchange",
      handleFullscreenChange
    );

    document.addEventListener(
      "keydown",
      handleEscape
    );

    return () => {
      document.removeEventListener(
        "fullscreenchange",
        handleFullscreenChange
      );

      document.removeEventListener(
        "keydown",
        handleEscape
      );
    };
  }, []);


  const {
    graph,
    sourceFiles,
    isMock,
    navigateToLocation
  } = useGraph();

  // Create city graph using actual repository symbols

  const cityGraph = useMemo(() => {

    const nodes = graph.nodes
      .filter(isVisibleSymbol)
      .map((node) => ({
        ...node,

        label:
          node.label ||
          node.name ||
          node.id,

        folder:
          node.folder ||
          node.file
            .split("/")
            .slice(0, -1)
            .join("/") ||
          "root",

        loc:
          Number(
            node.loc ??
            node.metrics?.loc ??
            0
          ) || 0,

        complexity:
          Number(
            node.complexity ??
            node.metrics?.complexity ??
            0
          ) || 0
      }));

    const ids = new Set(
      nodes.map((node) => node.id)
    );

    const edges = graph.edges.filter(
      (edge) =>
        isCallEdge(edge) &&
        ids.has(edge.source) &&
        ids.has(edge.target)
    );

    return {
      ...graph,
      nodes,
      edges
    };

  }, [graph]);

  // Selection and camera

  const [selectedId, setSelectedId] =
    useState(null);

  const [focusId, setFocusId] =
    useState(null);

  const [focusKey, setFocusKey] =
    useState(0);

  // Visualization controls

  const [colorMode, setColorMode] =
    useState("complexity");

  const [showConnections, setShowConnections] =
    useState(true);

  const [replay, setReplay] =
    useState(false);

  // Impact analysis

  const [analysis, setAnalysis] =
    useState(null);

  const [impacted, setImpacted] =
    useState([]);

  const [tour, setTour] =
    useState([]);

  const [tourStep, setTourStep] =
    useState(0);

  // Execution replay

  const [executionFrame, setExecutionFrame] =
    useState(null);

  const [executionKey, setExecutionKey] =
    useState(0);

  // ====================================================
  // SELECTED SYMBOLS
  // ====================================================

  const selectedNode = cityGraph.nodes.find(
    (node) => node.id === selectedId
  );

  const focusedNode = cityGraph.nodes.find(
    (node) => node.id === focusId
  );

  const inspectedNode = executionFrame
    ? focusedNode
    : selectedNode;

  const sourceNode =
    focusedNode || inspectedNode;

  // ====================================================
  // AUTOMATIC IMPACT TOUR
  // ====================================================

  useEffect(() => {

    if (
      tour.length === 0 ||
      tourStep >= tour.length
    ) {
      return;
    }

    const timer = setTimeout(() => {

      const item = tour[tourStep];

      setImpacted((previous) => [
        ...new Set([
          ...previous,
          item.id
        ])
      ]);

      setFocusId(item.id);

      setFocusKey(
        (previous) => previous + 1
      );

      setTourStep(
        (previous) => previous + 1
      );

    }, 1800);

    return () => clearTimeout(timer);

  }, [tour, tourStep]);

  // ====================================================


  // ====================================================
  // REPOSITORY METRICS
  // ====================================================

  const metrics = useMemo(() => {

    const folders = new Set(
      cityGraph.nodes.map(
        (node) => node.folder || "root"
      )
    );

    // Avoid counting module, class and function
    // source lines multiple times.

    const sourceLOC = Object.values(
      sourceFiles || {}
    )
      .filter(
        (source) =>
          typeof source === "string"
      )
      .reduce(
        (total, source) =>
          total +
          (source.length
            ? source.split(/\r?\n/).length
            : 0),
        0
      );

    const fallbackLOC =
      cityGraph.nodes.reduce(
        (total, node) =>
          total + (node.loc || 0),
        0
      );

    const totalLOC =
      graph.stats?.total_loc ??
      (sourceLOC || fallbackLOC);

    return {
      modules: cityGraph.nodes.length,

      dependencies: cityGraph.edges.length,

      folders: folders.size,

      totalLOC
    };

  }, [cityGraph, graph, sourceFiles]);

  // ====================================================
  // EXECUTION FRAME HANDLER
  // ====================================================

  const handleExecutionFrame = useCallback(
    (frame) => {

      if (!frame) return;

      const normalizedFrame = {
        ...frame,

        visited: Array.from(
          frame.visited || []
        ),

        failed: Array.from(
          frame.failed || []
        )
      };

      setTour([]);

      setTourStep(0);

      setAnalysis(null);

      setImpacted([]);

      setReplay(false);

      setExecutionFrame(normalizedFrame);

      if (normalizedFrame.activeNodeId) {

        setFocusId(
          normalizedFrame.activeNodeId
        );

        setFocusKey(
          (previous) => previous + 1
        );
      }

    },
    []
  );

  // ====================================================
  // RESET EXECUTION
  // ====================================================

  const resetExecution = useCallback(() => {

    setExecutionFrame(null);

    setSelectedId(null);

    setFocusId(null);

    setFocusKey(
      (previous) => previous + 1
    );

    setAnalysis(null);

    setImpacted([]);

    setTour([]);

    setTourStep(0);

    setReplay(false);

  }, []);

  // ====================================================
  // BUILDING SELECTION
  // ====================================================

  function selectBuilding(value) {

    const nodeId =
      typeof value === "object"
        ? value?.id
        : value;

    const exists = cityGraph.nodes.some(
      (node) => node.id === nodeId
    );

    if (!exists) return;

    setExecutionFrame(null);

    setExecutionKey(
      (previous) => previous + 1
    );

    setTour([]);

    setTourStep(0);

    setSelectedId(nodeId);

    setFocusId(nodeId);

    setFocusKey(
      (previous) => previous + 1
    );

    setAnalysis(null);

    setImpacted([]);

    setReplay(false);
  }

  // ====================================================
  // BLAST RADIUS SIMULATION
  // ====================================================

  function simulateImpact() {

    if (!selectedId) return;

    setExecutionFrame(null);

    setExecutionKey(
      (previous) => previous + 1
    );

    setReplay(false);

    const result = analyzeImpact(
      cityGraph,
      selectedId
    );

    if (!result) return;

    const ordered = [
      ...(result.upstream || [])
    ].sort(
      (a, b) => a.depth - b.depth
    );

    setAnalysis(result);

    setImpacted([]);

    setFocusId(selectedId);

    setFocusKey(
      (previous) => previous + 1
    );

    setTourStep(0);

    setTour(ordered);
  }

  // ====================================================
  // SOURCE CODE NAVIGATION
  // ====================================================

  function openSource(node) {

    if (!node?.file) return;

    const event = executionFrame?.event;

    const line =
      event?.nodeId === node.id
        ? event.line ||
          node.start_line ||
          1
        : node.start_line || 1;

    navigateToLocation(
      node.file,
      line,
      node.id
    );
  }

  // ====================================================
  // RESET CITY
  // ====================================================

  function resetCity() {

    resetExecution();

    setExecutionKey(
      (previous) => previous + 1
    );

    setColorMode("complexity");

    setShowConnections(true);
  }

  // ====================================================
  // DERIVED IMPACT STATISTICS
  // ====================================================

  const directCount =
    analysis?.directImpact?.length || 0;

  const indirectCount =
    analysis?.indirectImpact?.length || 0;

  const affectedCount =
    analysis?.affectedNodes?.length || 0;

  const dependencyCount =
    analysis?.downstream?.length || 0;

  const affectedLOC =
    analysis?.totalAffectedLOC || 0;

  const affectedFiles =
    analysis?.totalAffectedFiles || 0;

  const exposure =
    analysis?.impactPercentage || 0;

  const isTracking =
    tour.length > 0 &&
    tourStep < tour.length;

  // ====================================================
  // USER INTERFACE
  // ====================================================

  return (
    <div
      ref={cityRef}
      className={
        `code-city ${isFullscreen ? "city-fullscreen" : ""}`
      }
    >

      {/* HEADER */}

      <div className="city-header">

        <div>

          <div className="city-title">

            <Box size={24} />

            <h2>3D Code City</h2>

          </div>

          <p>
            Explore repository architecture as an
            interactive three-dimensional city.
          </p>

        </div>

        <span className="city-badge">

          {isMock
            ? "SAMPLE GRAPH"
            : "REPOSITORY GRAPH"}

        </span>

      </div>

      {/* REPOSITORY STATISTICS */}

      <div className="city-stats">

        <Metric
          icon={Box}
          label="Symbols"
          value={metrics.modules}
        />

        <Metric
          icon={Network}
          label="Call Dependencies"
          value={metrics.dependencies}
        />

        <Metric
          icon={Layers3}
          label="Districts"
          value={metrics.folders}
        />

        <Metric
          icon={Activity}
          label="Lines of Code"
          value={
            metrics.totalLOC.toLocaleString()
          }
        />

      </div>

      {/* VISUALIZATION TOOLBAR */}

      <div className="city-toolbar">

        <div className="city-toolbar-group">

          <button
            className={
              colorMode === "complexity"
                ? "active"
                : ""
            }
            onClick={() =>
              setColorMode("complexity")
            }
          >

            Complexity

          </button>

          <button
            className={
              colorMode === "folder"
                ? "active"
                : ""
            }
            onClick={() =>
              setColorMode("folder")
            }
          >

            Districts

          </button>

          <button
            className={
              showConnections
                ? "active"
                : ""
            }
            onClick={() =>
              setShowConnections(
                (previous) => !previous
              )
            }
          >

            <Network size={15} />

            {showConnections
              ? "Hide Connections"
              : "Show Connections"}

          </button>

        </div>

        <div className="city-toolbar-group">

          <button
            className={
              replay ? "active" : ""
            }
            disabled={
              Boolean(executionFrame) ||
              !cityGraph.edges.length
            }
            onClick={() =>
              setReplay(
                (previous) => !previous
              )
            }
          >

            <Play size={15} />

            {replay
              ? "Stop Data Flow"
              : "Animate Data Flow"}

          </button>

          <button
            type="button"
            className="city-fullscreen-button"
            onClick={toggleFullscreen}
            aria-pressed={isFullscreen}
            title={isFullscreen ? "Exit full view" : "Full window view"}
          >
            {isFullscreen
              ? <Minimize2 size={15} />
              : <Maximize2 size={15} />
            }

            {isFullscreen
              ? "Exit Full View"
              : "Full Window"
            }
          </button>

          <button onClick={resetCity}>

            <RotateCcw size={15} />

            Reset City

          </button>

        </div>

      </div>

      {/* EXECUTION REPLAY */}

      <ExecutionReplay
        key={executionKey}
        graph={cityGraph}
        onFrame={handleExecutionFrame}
        onReset={resetExecution}
      />

      {/* CITY AND INSPECTOR */}

      <div className="city-layout">

        <div className="city-canvas">

          <div className="city-canvas-overlay">

            <span>

              <span className="city-live-dot" />

              {executionFrame
                ? "EXECUTION REPLAY"
                : isTracking
                  ? "TRACKING IMPACT"
                  : "INTERACTIVE CITY"}

            </span>

            <small>

              Drag to rotate · Scroll to zoom

            </small>

          </div>

          {cityGraph.nodes.length > 0 ? (

            <Canvas
              shadows="percentage"
              dpr={[1, 1.5]}
              camera={{
                position: [24, 24, 30],
                fov: 45,
                near: 0.1,
                far: 1000
              }}
            >

              <CityScene
                graph={cityGraph}
                selectedId={selectedId}
                onSelect={selectBuilding}
                impacted={impacted}
                replay={replay}
                colorMode={colorMode}
                showConnections={showConnections}
                focusId={focusId}
                focusKey={focusKey}
                executionFrame={executionFrame}
                analysis={analysis}
              />

            </Canvas>

          ) : (

            <div className="city-empty-state">

              <Box size={36} />

              <h4>No repository symbols available</h4>

              <p>
                Load a supported repository to
                generate the 3D Code City.
              </p>

            </div>

          )}

        </div>

        {/* SYMBOL INSPECTOR */}

        <aside className="city-inspector">

          <div className="city-inspector-heading">

            <Box size={18} />

            <h3>Symbol Inspector</h3>

          </div>

          {inspectedNode ? (

            <>

              <div className="city-selected-module">

                <div
                  className="city-module-indicator"
                  style={{
                    backgroundColor:
                      executionFrame
                        ? getStatusColor(
                            getExecutionStatus(
                              inspectedNode.id,
                              executionFrame
                            )
                          )
                        : getComplexityColor(
                            inspectedNode.complexity
                          )
                  }}
                />

                <h3>
                  {inspectedNode.label}
                </h3>

                <p>
                  {inspectedNode.file}
                </p>

              </div>

              <div className="city-details">

                <Detail
                  label="Symbol Type"
                  value={
                    inspectedNode.type ||
                    inspectedNode.kind
                  }
                />

                <Detail
                  label="District"
                  value={inspectedNode.folder}
                />

                <Detail
                  label="Lines of Code"
                  value={inspectedNode.loc}
                />

                <Detail
                  label="Complexity"
                  value={inspectedNode.complexity}
                  color={getComplexityColor(
                    inspectedNode.complexity
                  )}
                />

                <Detail
                  label="Start Line"
                  value={
                    inspectedNode.start_line ||
                    "—"
                  }
                />

                <Detail
                  label="End Line"
                  value={
                    inspectedNode.end_line ||
                    "—"
                  }
                />

                <Detail
                  label="Dependencies"
                  value={
                    cityGraph.edges.filter(
                      (edge) =>
                        edge.source ===
                        inspectedNode.id
                    ).length
                  }
                />

                <Detail
                  label="Dependents"
                  value={
                    cityGraph.edges.filter(
                      (edge) =>
                        edge.target ===
                        inspectedNode.id
                    ).length
                  }
                />

              </div>

              <p className="city-description">

                {inspectedNode.description ||
                  inspectedNode.signature ||
                  "Repository source symbol."}

              </p>

              <button
                className="city-impact-button"
                disabled={!inspectedNode.file}
                onClick={() =>
                  openSource(inspectedNode)
                }
                style={{
                  marginBottom: 8
                }}
              >

                <Box size={17} />

                Open in Code Explorer

              </button>

              {!executionFrame && (

                <button
                  className="city-impact-button"
                  onClick={simulateImpact}
                  disabled={
                    isTracking ||
                    !selectedId
                  }
                >

                  <Radar size={17} />

                  {isTracking
                    ? "Simulating Impact..."
                    : "Simulate Blast Radius"}

                </button>

              )}

            </>

          ) : (

            <div className="city-empty-state">

              <Box size={36} />

              <h4>Select a building</h4>

              <p>
                Click any building to inspect
                its source symbol, complexity
                and dependencies.
              </p>

            </div>

          )}

          {/* IMPACT RESULTS */}

          {analysis && (

            <div className="city-impact-results">

              <h3>

                <Radar size={17} />

                Blast Radius Results

              </h3>

              <Detail
                label="Affected Symbols"
                value={
                  `${impacted.length}/${affectedCount}`
                }
                color={COLORS.high}
              />

              <Detail
                label="Direct Impact"
                value={directCount}
                color={COLORS.direct}
              />

              <Detail
                label="Indirect Impact"
                value={indirectCount}
                color={COLORS.indirect}
              />

              <Detail
                label="Affected Files"
                value={affectedFiles}
              />

              <Detail
                label="Dependencies"
                value={dependencyCount}
              />

              <Detail
                label="Affected LOC"
                value={affectedLOC}
              />

              <Detail
                label="Impact Exposure"
                value={`${exposure}%`}
              />

              <Detail
                label="Maximum Depth"
                value={analysis.maxDepth || 0}
              />

              <Detail
                label="Risk Level"
                value={analysis.riskLevel}
                color={
                  analysis.riskLevel === "HIGH"
                    ? COLORS.high
                    : analysis.riskLevel === "MEDIUM"
                      ? COLORS.medium
                      : COLORS.low
                }
              />

              {affectedCount === 0 && (

                <p className="city-description">

                  No resolved callers were found
                  for this symbol.

                </p>

              )}

              <p className="city-description">

                Estimated total impact based on
                resolved static call dependencies.

              </p>

            </div>

          )}

          {/* EXECUTION DETAILS */}

          {executionFrame && (

            <div className="city-impact-results">

              <h3>

                <Activity size={17} />

                Execution Status

              </h3>

              <Detail
                label="Current Event"
                value={
                  executionFrame.event?.type ||
                  "Waiting"
                }
              />

              <Detail
                label="Source Line"
                value={
                  executionFrame.event?.line ||
                  "—"
                }
              />

              <Detail
                label="Visited Symbols"
                value={
                  executionFrame.visited?.length ||
                  0
                }
                color={COLORS.low}
              />

              <Detail
                label="Failed Symbols"
                value={
                  executionFrame.failed?.length ||
                  0
                }
                color={COLORS.high}
              />

              <p className="city-description">

                Simulated execution based on
                the repository call graph.

              </p>

            </div>

          )}

          {/* SYMBOL NAVIGATION */}

          <div className="city-module-list">

            <h4>Repository Symbols</h4>

            {cityGraph.nodes.map((node) => (

              <button
                key={node.id}
                title={node.file}
                className={
                  selectedId === node.id ||
                  focusId === node.id
                    ? "active"
                    : ""
                }
                onClick={() =>
                  selectBuilding(node.id)
                }
              >

                <span
                  className="city-module-dot"
                  style={{
                    backgroundColor:
                      executionFrame
                        ? getStatusColor(
                            getExecutionStatus(
                              node.id,
                              executionFrame
                            )
                          )
                        : getComplexityColor(
                            node.complexity
                          )
                  }}
                />

                <span>
                  {node.label}
                </span>

                <small>
                  {node.loc} LOC
                </small>

              </button>

            ))}

          </div>

        </aside>

      </div>

      {/* MONACO SOURCE CODE EDITOR */}

      <SourceCodePanel
        node={sourceNode}
        executionFrame={executionFrame}
        sourceFiles={sourceFiles}
      />

      {/* LEGEND */}

      <div className="city-legend">

        {executionFrame ? (

          <>

            <LegendItem
              color={COLORS.active}
              label="Executing"
            />

            <LegendItem
              color={COLORS.low}
              label="Visited"
            />

            <LegendItem
              color={COLORS.high}
              label="Failed"
            />

            <LegendItem
              color={COLORS.pending}
              label="Pending"
            />

          </>

        ) : analysis ? (

          <>

            <LegendItem
              color={COLORS.high}
              label="Impacted Symbol"
            />

            <LegendItem
              color={COLORS.dependency}
              label="Call Dependency"
            />

            <LegendItem
              color={COLORS.impact}
              label="Impact Propagation"
            />

          </>

        ) : (

          <>

            <LegendItem
              color={COLORS.low}
              label="Low Complexity"
            />

            <LegendItem
              color={COLORS.medium}
              label="Medium Complexity"
            />

            <LegendItem
              color={COLORS.high}
              label="High Complexity"
            />

            <LegendItem
              color={COLORS.dependency}
              label="Call Dependency"
            />

            <LegendItem
              color={COLORS.packet}
              label="Data Packet"
            />

          </>

        )}

      </div>

      <div className="city-footer">

        Building height represents lines of code.
        Building color represents complexity,
        district or execution status.
        Districts represent repository folders.
        Roads represent resolved call dependencies.

      </div>

    </div>
  );
}