
import { useState, useEffect } from "react";
import {
  Play, Pause, SkipForward, RotateCcw, Zap,
  Activity, GitBranch, CheckCircle2, Circle,
  Code2, Terminal, Gauge, Clock3
} from "lucide-react";
import "./LiveReplay.css";

const steps = [
  { line: 1, fn: "get_user()", message: "Execution started. Calling get_user().", type: "start", path: "get_user" },
  { line: 2, fn: "find_user()", message: "Looking up user in the database.", type: "call", path: "find_user" },
  { line: 3, fn: "if user:", message: "Checking whether the user exists.", type: "condition", path: "get_user" },
  { line: 4, fn: "process_user()", message: "Condition TRUE. Processing user data.", type: "success", path: "process_user" },
  { line: 12, fn: "validate_user()", message: "Validating user account status.", type: "call", path: "validate_user" },
  { line: 16, fn: "return user.is_active", message: "User validation completed.", type: "success", path: "validate_user" },
  { line: 13, fn: "format_response()", message: "Formatting the final response.", type: "call", path: "format_response" },
  { line: 19, fn: "return response", message: "Execution completed successfully.", type: "complete", path: "format_response" },
];

const code = [
  "def get_user(user_id):",
  "    user = find_user(user_id)",
  "    if user:",
  "        return process_user(user)",
  "    else:",
  '        return "User not found"',
  "",
  "def find_user(user_id):",
  "    return database.query(user_id)",
  "",
  "def process_user(user):",
  "    details = validate_user(user)",
  "    return format_response(details)",
  "",
  "def validate_user(user):",
  "    return user.is_active",
  "",
  "def format_response(details):",
  '    return {"status": "success"}',
];

export default function LiveReplay() {
  const [current, setCurrent] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState("1x");

  useEffect(() => {
    if (!playing) return;

    const timer = setInterval(() => {
      setCurrent(previous => {
        if (previous >= steps.length - 1) {
          return previous;
        }
        return previous + 1;
      });
    }, speed === "2x" ? 650 : speed === "0.5x" ? 1800 : 1200);

    return () => clearInterval(timer);
  }, [playing, speed]);

  useEffect(() => {
    if (current === steps.length - 1) {
      setPlaying(false);
    }
  }, [current]);

  const reset = () => {
    setPlaying(false);
    setCurrent(-1);
  };

  const next = () => {
    setPlaying(false);
    setCurrent(previous => Math.min(previous + 1, steps.length - 1));
  };

  const run = () => {
    if (current >= steps.length - 1) {
      setCurrent(-1);
    }
    setPlaying(true);
  };

  const activeStep = steps[current];
  const completed = current === steps.length - 1;
  const progress = current < 0 ? 0 : ((current + 1) / steps.length) * 100;

  return (
    <div className="replay-page">

      <header className="replay-heading">
        <div>
          <div className="replay-eyebrow">
            <Activity size={13} />
            EXECUTION INTELLIGENCE / WORKSPACE
          </div>
          <h1>Live Execution Replay<span>.</span></h1>
          <p>Follow the execution path, one instruction at a time.</p>
        </div>

        <div className="replay-status">
          <span className={playing ? "playing-dot" : "idle-dot"} />
          {playing ? "EXECUTING" : completed ? "COMPLETED" : current >= 0 ? "PAUSED" : "READY"}
        </div>
      </header>

      <section className="replay-toolbar">
        <div className="replay-buttons">
          <button
            className="replay-play"
            onClick={run}
            disabled={playing}
          >
            <Play size={14} fill="currentColor" />
            Run execution
          </button>

          <button
            className="replay-control-btn"
            onClick={() => setPlaying(false)}
            disabled={!playing}
          >
            <Pause size={14} />
            Pause
          </button>

          <button
            className="replay-control-btn"
            onClick={next}
            disabled={completed || playing}
          >
            <SkipForward size={14} />
            Step
          </button>

          <button className="replay-control-btn" onClick={reset}>
            <RotateCcw size={14} />
            Reset
          </button>
        </div>

        <div className="speed-control">
          <span>PLAYBACK SPEED</span>
          {["0.5x", "1x", "2x"].map(value => (
            <button
              key={value}
              className={speed === value ? "speed-active" : ""}
              onClick={() => setSpeed(value)}
            >
              {value}
            </button>
          ))}
        </div>
      </section>

      <section className="replay-progress">
        <div className="progress-info">
          <div>
            <span className="replay-section-label">EXECUTION PROGRESS</span>
            <strong>{current < 0 ? "00" : String(current + 1).padStart(2, "0")} <span>/ 08</span></strong>
          </div>
          <span>{Math.round(progress)}% COMPLETE</span>
        </div>

        <div className="progress-track">
          <div
            className="progress-fill"
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="progress-markers">
          <span>ENTRY POINT</span>
          <span>EXECUTION</span>
          <span>RETURN</span>
        </div>
      </section>

      <div className="replay-grid">

        <section className="replay-code-panel">
          <div className="replay-panel-title">
            <div>
              <Code2 size={15} />
              <strong>Source Code</strong>
            </div>
            <span>main.py</span>
          </div>

          <div className="replay-file-path">
            <span>e-commerce-api</span>
            <span>/</span>
            <strong>main.py</strong>
          </div>

          <div className="replay-code">
            {code.map((line, index) => {
              const lineNumber = index + 1;
              const isActive = activeStep?.line === lineNumber;

              return (
                <div
                  key={index}
                  className={`replay-line ${isActive ? "replay-line-active" : ""}`}
                >
                  <span className="replay-line-number">
                    {String(lineNumber).padStart(2, "0")}
                  </span>
                  <code>{line || " "}</code>
                  {isActive && (
                    <span className="execution-marker">
                      <span />
                      EXECUTING
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          <div className="replay-code-footer">
            <span>PYTHON 3.12</span>
            <span>UTF-8</span>
            <span>19 LINES</span>
          </div>
        </section>

        <section className="execution-panel">
          <div className="replay-panel-title">
            <div>
              <GitBranch size={15} />
              <strong>Execution Timeline</strong>
            </div>
            <span>CALL TRACE / 08 EVENTS</span>
          </div>

          <div className="execution-flow">
            {steps.map((step, index) => {
              const isCurrent = index === current;
              const isDone = index < current;

              return (
                <div
                  key={index}
                  className={`execution-step ${isCurrent ? "step-current" : ""} ${isDone ? "step-done" : ""}`}
                >
                  <div className="step-connector">
                    <div className="step-icon">
                      {isDone ? (
                        <CheckCircle2 size={16} />
                      ) : isCurrent ? (
                        <Activity size={16} />
                      ) : (
                        <Circle size={16} />
                      )}
                    </div>
                    {index !== steps.length - 1 && (
                      <span className="connector-line" />
                    )}
                  </div>

                  <div className="step-content">
                    <div className="step-top">
                      <strong>{step.fn}</strong>
                      <span>LN {String(step.line).padStart(2, "0")}</span>
                    </div>

                    <p>{step.message}</p>

                    {isCurrent && (
                      <span className="step-running">
                        <span />
                        CURRENT EXECUTION STEP
                      </span>
                    )}
                    {isDone && (
                      <span className="step-complete-label">COMPLETED</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <div className="replay-bottom-grid">

        <section className="execution-output">
          <div className="output-heading">
            <Terminal size={15} />
            <strong>Execution Console</strong>
            <span>STDOUT</span>
          </div>

          <div className="output-content">
            {current < 0 ? (
              <div className="output-muted">
                <span>›</span> Awaiting execution input...
              </div>
            ) : (
              <>
                <div className="output-success">
                  <span />
                  {completed ? "PROCESS EXITED SUCCESSFULLY" : "PROCESS RUNNING"}
                </div>
                <p>{activeStep.message}</p>
                {completed && (
                  <code>{'{"status": "success"}'}</code>
                )}
              </>
            )}
          </div>
        </section>

        <section className="execution-metrics">
          <div className="output-heading">
            <Gauge size={15} />
            <strong>Execution Snapshot</strong>
          </div>

          <div className="metric-row">
            <div>
              <span>Steps completed</span>
              <strong>{Math.max(0, current + 1)} / {steps.length}</strong>
            </div>
            <div>
              <span>Active function</span>
              <strong>{activeStep?.path || "—"}</strong>
            </div>
          </div>

          <div className="metric-row">
            <div>
              <span>Execution state</span>
              <strong>{completed ? "Finished" : playing ? "Running" : current >= 0 ? "Paused" : "Idle"}</strong>
            </div>
            <div>
              <span>Branch outcome</span>
              <strong>{current >= 3 ? "TRUE" : "PENDING"}</strong>
            </div>
          </div>
        </section>
      </div>

      <footer className="replay-footer">
        <span><Clock3 size={11} /> SAMPLE EXECUTION DATA</span>
        <span>TRACEVERSE / REPLAY MODULE</span>
      </footer>

    </div>
  );
}
