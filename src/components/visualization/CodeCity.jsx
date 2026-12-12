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
  Html,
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
  Activity
} from "lucide-react";

import * as THREE from "three";

import Building, {
  getComplexityColor
} from "./Building.jsx";

import CameraController from "./CameraController.jsx";
import ExecutionReplay from "./ExecutionReplay.jsx";
import SourceCodePanel from "./SourceCodePanel.jsx";

import { analyzeImpact } from "../../utils/graphAnalysis.js";
import { useGraph } from "../../context/GraphContext.jsx";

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
  pending: "#475569",
  dependency: "#38bdf8",
  impact: "#ff3355",
  packet: "#fde047"
};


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
      (items) => Math.ceil(Math.sqrt(items.length))
    )
  );

  const spacing = Math.max(
    14,
    maxColumns * 3.5 + 6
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
        (districtIndex % 2) * spacing - spacing / 2;

      const districtZ =
        Math.floor(districtIndex / 2) * spacing -
        spacing / 2;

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
        position: [districtX, -0.08, districtZ],
        width: Math.max(7, columns * 3.5 + 2),
        depth: Math.max(7, rows * 3.5 + 2)
      });
    }
  );

  return { positions, districts };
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
    <mesh ref={packetRef} position={start}>
      <sphereGeometry args={[0.15, 16, 16]} />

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
          color="#172334"
          transparent
          opacity={0.8}
        />
      </mesh>

      <Html
        position={[
          0,
          0.25,
          district.depth / 2 + 0.4
        ]}
        center
        distanceFactor={15}
      >
        <div className="city-district-label">
          {district.name.toUpperCase()}
        </div>
      </Html>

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
  executionFrame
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

  return (
    <>
      <color
        attach="background"
        args={["#080e18"]}
      />

      <fog
        attach="fog"
        args={["#080e18", 65, 180]}
      />

      <ambientLight intensity={1.4} />

      <directionalLight
        position={[15, 25, 15]}
        intensity={2.5}
        castShadow
      />

      <pointLight
        position={[-15, 12, -10]}
        color="#38bdf8"
        intensity={40}
      />

      <Grid
        position={[0, -0.2, 0]}
        args={[200, 200]}
        cellSize={1}
        cellThickness={0.5}
        cellColor="#1e293b"
        sectionSize={5}
        sectionThickness={1}
        sectionColor="#334155"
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

      {showConnections &&
        graph.edges.map((edge) => {

          const active = executionFrame
            ? executionFrame.activeEdgeId === edge.id
            : relatedNodes.has(edge.source) &&
              relatedNodes.has(edge.target);

          return (
            <DependencyRoad
              key={edge.id}
              start={positions[edge.source]}
              end={positions[edge.target]}
              active={active}
              executionMode={Boolean(executionFrame)}
              replay={
                executionFrame
                  ? active
                  : replay
              }
            />
          );
        })}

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
          onSelect={() => onSelect(node.id)}
        />
      ))}

      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.08}
        minDistance={5}
        maxDistance={150}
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
            ? Math.max(1, focusNode.loc / 45)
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
        style={{ backgroundColor: color }}
      />

      {label}
    </div>
  );
}


// ======================================================
// MAIN CODE CITY COMPONENT
// ======================================================

export default function CodeCity() {

  // Shared graph context
  const {
    graph,
    sourceFiles,
    isMock
  } = useGraph();

  const cityGraph = graph;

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
  // SELECTED MODULES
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
        ...new Set([...previous, item.id])
      ]);

      setFocusId(item.id);

      setFocusKey((previous) => previous + 1);

      setTourStep((previous) => previous + 1);

    }, 1800);

    return () => clearTimeout(timer);

  }, [tour, tourStep]);


  // ====================================================
  // RESET WHEN REPOSITORY CHANGES
  // ====================================================

  useEffect(() => {

    setSelectedId(null);
    setFocusId(null);
    setFocusKey((previous) => previous + 1);

    setAnalysis(null);
    setImpacted([]);

    setTour([]);
    setTourStep(0);

    setReplay(false);
    setExecutionFrame(null);

    setExecutionKey((previous) => previous + 1);

  }, [cityGraph]);


  // ====================================================
  // REPOSITORY METRICS
  // ====================================================

  const metrics = useMemo(() => {

    return {
      modules: cityGraph.nodes.length,

      dependencies: cityGraph.edges.length,

      folders: new Set(
        cityGraph.nodes.map(
          (node) => node.folder
        )
      ).size,

      totalLOC: cityGraph.nodes.reduce(
        (total, node) =>
          total + (node.loc || 0),
        0
      )
    };

  }, [cityGraph]);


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

  const affectedLOC = cityGraph.nodes
    .filter(
      (node) => impacted.includes(node.id)
    )
    .reduce(
      (total, node) => total + node.loc,
      0
    );

  const exposure =
    cityGraph.nodes.length > 1
      ? Math.round(
          (
            impacted.length /
            (cityGraph.nodes.length - 1)
          ) * 100
        )
      : 0;

  const isTracking =
    tour.length > 0 &&
    tourStep < tour.length;


  // ====================================================
  // USER INTERFACE
  // ====================================================

  return (
    <div className="code-city">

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
          label="Modules"
          value={metrics.modules}
        />

        <Metric
          icon={Network}
          label="Dependencies"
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
          value={metrics.totalLOC.toLocaleString()}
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
              showConnections ? "active" : ""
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
            className={replay ? "active" : ""}
            disabled={Boolean(executionFrame)}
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

          <Canvas
            shadows
            dpr={[1, 1.5]}
            camera={{
              position: [24, 24, 30],
              fov: 45,
              near: 0.1,
              far: 500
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
            />

          </Canvas>

        </div>


        {/* MODULE INSPECTOR */}

        <aside className="city-inspector">

          <div className="city-inspector-heading">
            <Box size={18} />
            <h3>Module Inspector</h3>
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
                  label="Module Type"
                  value={inspectedNode.type}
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
                {inspectedNode.description}
              </p>

              {!executionFrame && (

                <button
                  className="city-impact-button"
                  onClick={simulateImpact}
                  disabled={isTracking}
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
                its source module, complexity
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
                label="Affected Modules"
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

              <p className="city-description">
                Estimated impact based on static
                repository dependencies.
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
                label="Visited Modules"
                value={
                  executionFrame.visited?.length || 0
                }
                color={COLORS.low}
              />

              <Detail
                label="Failed Modules"
                value={
                  executionFrame.failed?.length || 0
                }
                color={COLORS.high}
              />

              <p className="city-description">
                Simulated execution based on
                the repository dependency graph.
              </p>

            </div>

          )}


          {/* MODULE NAVIGATION */}

          <div className="city-module-list">

            <h4>Repository Modules</h4>

            {cityGraph.nodes.map((node) => (

              <button
                key={node.id}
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

                <span>{node.label}</span>

                <small>{node.loc} LOC</small>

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
              label="Impacted Module"
            />

            <LegendItem
              color={COLORS.dependency}
              label="Dependency"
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
              label="Dependency"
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
        Building color represents complexity or
        execution status. Districts represent
        repository folders.

      </div>

    </div>
  );
}