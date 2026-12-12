import { useEffect, useState } from "react";
import {
  Play,
  Pause,
  RotateCcw,
  Activity
} from "lucide-react";

import {
  generateExecutionTrace
} from "../../utils/executionEngine";

export default function ExecutionReplay({
  graph,
  onFrame,
  onReset
}) {
  const [entry, setEntry] = useState(
    graph.nodes[0]?.id || ""
  );

  const [scenario, setScenario] = useState("success");
  const [events, setEvents] = useState([]);
  const [step, setStep] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);

  const currentEvent = events[step];
  const finished =
    events.length > 0 && step >= events.length - 1;

  function startReplay() {
    if (!entry) return;

    const trace = generateExecutionTrace(
      graph,
      entry,
      scenario
    );

    onReset?.();

    setEvents(trace);
    setStep(0);
    setPlaying(trace.length > 1);
  }

  function resetReplay() {
    setPlaying(false);
    setEvents([]);
    setStep(-1);

    onReset?.();
  }

  useEffect(() => {
    if (!playing || finished) return;

    const timer = setTimeout(() => {
      setStep((previous) =>
        Math.min(previous + 1, events.length - 1)
      );
    }, 1400 / speed);

    return () => clearTimeout(timer);
  }, [playing, step, speed, finished, events.length]);

  useEffect(() => {
    if (finished) {
      setPlaying(false);
    }
  }, [finished]);

  useEffect(() => {
    if (step < 0 || !currentEvent) return;

    const visibleEvents = events.slice(0, step + 1);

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
          .filter((event) => event.type === "error")
          .map((event) => event.nodeId)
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
  }, [step, events, currentEvent, onFrame]);

  const progress = events.length
    ? Math.round(((step + 1) / events.length) * 100)
    : 0;

  return (
    <div className="city-execution-panel">

      <div className="city-execution-heading">
        <Activity size={18} />
        <strong>3D EXECUTION REPLAY</strong>
        <span>SIMULATION MODE</span>
      </div>

      <div className="city-execution-controls">

        <select
          value={entry}
          disabled={playing}
          onChange={(event) =>
            setEntry(event.target.value)
          }
        >
          {graph.nodes.map((node) => (
            <option key={node.id} value={node.id}>
              {node.label}
            </option>
          ))}
        </select>

        <select
          value={scenario}
          disabled={playing}
          onChange={(event) =>
            setScenario(event.target.value)
          }
        >
          <option value="success">
            Successful execution
          </option>

          <option value="auth-failure">
            Authentication failure
          </option>

          <option value="payment-failure">
            Payment failure
          </option>
        </select>

        <button onClick={startReplay}>
          <Play size={15} />
          Start Replay
        </button>

        <button
          disabled={!events.length || finished}
          onClick={() => setPlaying(!playing)}
        >
          {playing
            ? <Pause size={15} />
            : <Play size={15} />}

          {playing ? "Pause" : "Resume"}
        </button>

        <button onClick={resetReplay}>
          <RotateCcw size={15} />
          Reset
        </button>

        <select
          value={speed}
          onChange={(event) =>
            setSpeed(Number(event.target.value))
          }
        >
          <option value={0.5}>0.5x</option>
          <option value={1}>1x</option>
          <option value={2}>2x</option>
          <option value={3}>3x</option>
        </select>

      </div>

      <div className="city-execution-progress">
        <div style={{ width: `${progress}%` }} />
      </div>

      <div className="city-execution-status">
        <span>
          Event {Math.max(0, step + 1)} / {events.length}
        </span>

        <strong>{progress}%</strong>
      </div>

      <div className="city-execution-console">
        {currentEvent
          ? currentEvent.message ||
            currentEvent.description ||
            currentEvent.type
          : "Select an entry module to begin execution."}
      </div>

      {finished && (
        <div
          className={
            events.some((event) => event.type === "error")
              ? "city-execution-failed"
              : "city-execution-success"
          }
        >
          {events.some((event) => event.type === "error")
            ? "Execution failed"
            : "Execution completed successfully"}
        </div>
      )}

    </div>
  );
}