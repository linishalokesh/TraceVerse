import { useEffect, useState, useMemo } from "react";

import {
  Play,
  Pause,
  RotateCcw,
  Activity
} from "lucide-react";

import {
  generateExecutionTrace
} from "../../utils/executionEngine";

import "./ExecutionReplay.css";

// Identify resolved call relationships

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

// Identify authentication-related symbols

function isAuthNode(node) {
  return /auth|login|credential|permission|verify_token/i.test(
    [
      node.id,
      node.label,
      node.name,
      node.qualname
    ].filter(Boolean).join(" ")
  );
}

// Identify payment-related symbols

function isPaymentNode(node) {
  return /payment|charge_card|pay_card|checkout|billing/i.test(
    [
      node.id,
      node.label,
      node.name,
      node.qualname
    ].filter(Boolean).join(" ")
  );
}

// Find symbols reachable from the entry point

function getReachableNodes(graph, entry) {
  const visited = new Set();

  const adjacency = new Map();

  graph.edges.forEach((edge) => {
    if (!adjacency.has(edge.source)) {
      adjacency.set(edge.source, []);
    }

    adjacency.get(edge.source).push(
      edge.target
    );
  });

  const queue = entry ? [entry] : [];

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

// Main execution replay component

export default function ExecutionReplay({
  graph,
  onFrame,
  onReset
}) {

  // Use resolved call dependencies only

  const executionGraph = useMemo(
    () => ({
      ...graph,

      edges: graph.edges.filter(isCallEdge)
    }),
    [graph]
  );

  // Identify valid repository entry points

  const entryNodes = useMemo(() => {
    return graph.nodes
      .filter((node) =>
        !node.nodeType &&
        node.file &&
        ["function", "method", "module"].includes(
          node.type || node.kind
        )
      )
      .sort((a, b) => {
        const aEntry =
          a.tags?.includes("entrypoint") ? 1 : 0;

        const bEntry =
          b.tags?.includes("entrypoint") ? 1 : 0;

        return bEntry - aEntry;
      });
  }, [graph]);

  const [entry, setEntry] = useState(
    entryNodes[0]?.id || ""
  );

  const [scenario, setScenario] =
    useState("success");

  const [events, setEvents] =
    useState([]);

  const [step, setStep] =
    useState(-1);

  const [playing, setPlaying] =
    useState(false);

  const [speed, setSpeed] =
    useState(1);

  // Check reachable failure scenarios

  const reachableNodes = useMemo(
    () =>
      getReachableNodes(
        executionGraph,
        entry
      ),
    [executionGraph, entry]
  );

  const hasAuth = reachableNodes.some(
    isAuthNode
  );

  const hasPayment = reachableNodes.some(
    isPaymentNode
  );

  const validEntry = entryNodes.some(
    (node) => node.id === entry
  );

  const validScenario =
    scenario === "success" ||
    scenario === "failure" ||
    (scenario === "auth-failure" && hasAuth) ||
    (scenario === "payment-failure" && hasPayment);

  const currentEvent = events[step];

  const finished =
    events.length > 0 &&
    step >= events.length - 1;

  const hasErrors = events.some(
    (event) => event.type === "error"
  );

  const successful =
    finished &&
    !hasErrors &&
    currentEvent?.success === true;

  // Reset when repository changes

  useEffect(() => {
    setEntry(entryNodes[0]?.id || "");

    setScenario("success");

    setEvents([]);

    setStep(-1);

    setPlaying(false);
  }, [graph, entryNodes]);

  // Reset unavailable scenarios

  useEffect(() => {
    if (!validScenario) {
      setScenario("success");
      setEvents([]);
      setStep(-1);
      setPlaying(false);
    }
  }, [validScenario]);

  // Start execution replay

  function startReplay() {
    if (!validEntry || !validScenario) {
      return;
    }

    const trace = generateExecutionTrace(
      executionGraph,
      entry,
      scenario
    );

    onReset?.();

    setEvents(trace);

    setStep(
      trace.length ? 0 : -1
    );

    setPlaying(
      trace.length > 1
    );
  }

  // Reset execution replay

  function resetReplay() {
    setPlaying(false);

    setEvents([]);

    setStep(-1);

    onReset?.();
  }

  // Automatic playback

  useEffect(() => {
    if (
      !playing ||
      finished ||
      !events.length
    ) {
      return;
    }

    const timer = setTimeout(() => {
      setStep((previous) =>
        Math.min(
          previous + 1,
          events.length - 1
        )
      );
    }, 1400 / speed);

    return () => clearTimeout(timer);

  }, [
    playing,
    step,
    speed,
    finished,
    events.length
  ]);

  // Stop playback when finished

  useEffect(() => {
    if (finished) {
      setPlaying(false);
    }
  }, [finished]);

  // Synchronize execution with 3D Code City

  useEffect(() => {
    if (step < 0 || !currentEvent) {
      return;
    }

    const visibleEvents = events.slice(
      0,
      step + 1
    );

    const visited = [
      ...new Set(
        visibleEvents
          .map((event) => event.nodeId)
          .filter(Boolean)
      )
    ];

    const failed = [
      ...new Set(
        visibleEvents
          .filter(
            (event) => event.type === "error"
          )
          .map((event) => event.nodeId)
          .filter(Boolean)
      )
    ];

    onFrame?.({
      activeNodeId:
        currentEvent.type === "finish"
          ? null
          : currentEvent.nodeId,

      activeEdgeId:
        currentEvent.type === "call"
          ? currentEvent.edgeId
          : null,

      visited,

      failed,

      event: currentEvent
    });

  }, [
    step,
    events,
    currentEvent,
    onFrame
  ]);

  // Calculate execution progress

  const progress = events.length
    ? Math.round(
        ((step + 1) / events.length) * 100
      )
    : 0;

  return (
    <div className="city-execution-panel">

      {/* Execution heading */}

      <div className="city-execution-heading">

        <Activity size={18} />

        <strong>
          3D EXECUTION REPLAY
        </strong>

        <span>
          SIMULATION MODE
        </span>

      </div>

      {/* Execution controls */}

      <div className="city-execution-controls">

        {/* Entry point selection */}

        <select
          value={entry}
          disabled={
            playing ||
            !entryNodes.length
          }
          onChange={(event) => {
            setEntry(event.target.value);
            setScenario("success");
            resetReplay();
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

              {node.label}

              {node.file
                ? ` — ${node.file}`
                : ""}

              {node.tags?.includes("entrypoint")
                ? " (Entry point)"
                : ""}

            </option>

          ))}

        </select>

        {/* Scenario selection */}

        <select
          value={scenario}
          disabled={playing}
          onChange={(event) => {
            setScenario(event.target.value);
            resetReplay();
          }}
        >

          <option value="success">
            Successful execution
          </option>

          <option value="failure">
            Simulated entry-point failure
          </option>

          <option
            value="auth-failure"
            disabled={!hasAuth}
          >
            Authentication failure
          </option>

          <option
            value="payment-failure"
            disabled={!hasPayment}
          >
            Payment failure
          </option>

        </select>

        {/* Start execution */}

        <button
          onClick={startReplay}
          disabled={
            !validEntry ||
            !validScenario ||
            playing
          }
        >

          <Play size={15} />

          Start Replay

        </button>

        {/* Pause and resume */}

        <button
          disabled={
            !events.length ||
            finished
          }
          onClick={() =>
            setPlaying(
              (previous) => !previous
            )
          }
        >

          {playing
            ? <Pause size={15} />
            : <Play size={15} />}

          {playing
            ? "Pause"
            : "Resume"}

        </button>

        {/* Reset */}

        <button onClick={resetReplay}>

          <RotateCcw size={15} />

          Reset

        </button>

        {/* Playback speed */}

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

          <option value={3}>
            3x
          </option>

          <option value={4}>
            4x
          </option>

        </select>

      </div>

      {/* Execution progress */}

      <div className="city-execution-progress">

        <div
          style={{
            width: `${progress}%`
          }}
        />

      </div>

      {/* Execution status */}

      <div className="city-execution-status">

        <span>

          Event {Math.max(0, step + 1)}

          {" / "}

          {events.length}

        </span>

        <strong>
          {progress}%
        </strong>

      </div>

      {/* Execution console */}

      <div className="city-execution-console">

        {currentEvent ? (

          <>

            <div>

              {currentEvent.message ||
                currentEvent.description ||
                currentEvent.type}

            </div>

            {currentEvent.file && (

              <small>

                {currentEvent.file}

                {currentEvent.line
                  ? ` : ${currentEvent.line}`
                  : ""}

              </small>

            )}

            {currentEvent.type === "condition" && (

              <div
                style={{
                  marginTop: 8
                }}
              >

                Condition:{" "}

                {currentEvent.condition === true
                  ? "TRUE"
                  : currentEvent.condition === false
                    ? "FALSE"
                    : "NOT EVALUATED"}

                {currentEvent.conditionText && (

                  <div>

                    {currentEvent.conditionText}

                  </div>

                )}

              </div>

            )}

          </>

        ) : (

          "Select an entry symbol to begin execution simulation."

        )}

      </div>

      {/* Final execution result */}

      {finished && (

        <div
          className={
            successful
              ? "city-execution-success"
              : "city-execution-failed"
          }
        >

          {successful
            ? "Simulation completed successfully"
            : hasErrors
              ? "Simulated execution failed"
              : "Simulation ended without confirmed success"}

        </div>

      )}

    </div>
  );
}