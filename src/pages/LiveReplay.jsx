
import { useState, useEffect } from "react";
import {
  Play, Pause, SkipForward, RotateCcw, Zap,
  Activity, GitBranch, CheckCircle2, Circle,
  Clock, Code2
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
      setCurrent(old => {
        if (old >= steps.length - 1) {
          setPlaying(false);
          return old;
        }
        return old + 1;
      });
    }, speed === "2x" ? 650 : speed === "0.5x" ? 1800 : 1200);

    return () => clearInterval(timer);
  }, [playing, speed]);

  const reset = () => {
    setPlaying(false);
    setCurrent(-1);
  };

  const next = () => {
    setCurrent(old => Math.min(old + 1, steps.length - 1));
    setPlaying(false);
  };

  const activeStep = steps[current];
  const completed = current === steps.length - 1;
  const progress = current < 0 ? 0 : ((current + 1) / steps.length) * 100;

  return (
    <div className="replay-page">
      <div className="replay-heading">
        <div>
          <div className="replay-eyebrow"><Activity size={13}/> EXECUTION INTELLIGENCE / WORKSPACE</div>
          <h1>Live Execution Replay</h1>
          <p>Watch your code execute, one step at a time.</p>
        </div>
        <div className="replay-status">
          <span className={playing ? "playing-dot" : "idle-dot"}/>
          {playing ? "EXECUTING" : completed ? "COMPLETED" : "READY"}
        </div>
      </div>

      <div className="replay-controls">
        <div className="replay-buttons">
          <button className="replay-play" onClick={() => {
            if (completed) setCurrent(-1);
            setPlaying(true);
          }} disabled={playing}>
            <Play size={16} fill="currentColor"/> Run
          </button>
          <button className="replay-control-btn" onClick={() => setPlaying(false)} disabled={!playing}>
            <Pause size={16}/> Pause
          </button>
          <button className="replay-control-btn" onClick={next} disabled={completed}>
            <SkipForward size={16}/> Step
          </button>
          <button className="replay-control-btn" onClick={reset}>
            <RotateCcw size={16}/> Reset
          </button>
        </div>
        <div className="speed-control">
          <span>Speed</span>
          {["0.5x", "1x", "2x"].map(s => (
            <button key={s} className={speed === s ? "speed-active" : ""} onClick={() => setSpeed(s)}>{s}</button>
          ))}
        </div>
      </div>

      <div className="replay-progress">
        <div className="progress-info">
          <span>EXECUTION PROGRESS</span>
          <strong>{current < 0 ? "0" : current + 1} / {steps.length} STEPS</strong>
        </div>
        <div className="progress-track">
          <div className="progress-fill" style={{width: `${progress}%`}}/>
        </div>
      </div>

      <div className="replay-grid">
        <section className="replay-code-panel">
          <div className="replay-panel-title">
            <div><Code2 size={16}/> <strong>Source Code</strong></div>
            <span>main.py</span>
          </div>
          <div className="replay-code">
            {code.map((line, i) => (
              <div key={i} className={`replay-line ${activeStep?.line === i + 1 ? "replay-line-active" : ""}`}>
                <span>{i + 1}</span>
                <code>{line || " "}</code>
                {activeStep?.line === i + 1 && <span className="execution-marker">▶</span>}
              </div>
            ))}
          </div>
          <div className="replay-code-footer">
            <span>PYTHON 3.12</span>
            <span>19 LINES</span>
          </div>
        </section>

        <section className="execution-panel">
          <div className="replay-panel-title">
            <div><GitBranch size={16}/> <strong>Execution Flow</strong></div>
            <span>CALL TRACE</span>
          </div>

          <div className="execution-flow">
            {steps.map((step, i) => (
              <div key={i} className={`execution-step ${i === current ? "step-current" : ""} ${i < current ? "step-done" : ""}`}>
                <div className="step-connector">
                  {i < current ? <CheckCircle2 size={17}/> : i === current ? <Activity size={17}/> : <Circle size={17}/>}
                  {i !== steps.length - 1 && <span className="connector-line"/>}
                </div>
                <div className="step-content">
                  <div className="step-top">
                    <strong>{step.fn}</strong>
                    <span>LINE {step.line}</span>
                  </div>
                  <p>{step.message}</p>
                  {i === current && <span className="step-running">CURRENT EXECUTION STEP</span>}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="replay-bottom-grid">
        <div className="execution-output">
          <div className="output-heading"><Zap size={15}/> Execution Output</div>
          <div className="output-content">
            {current < 0 ? (
              <span className="output-muted">Waiting for execution... Press Run to begin.</span>
            ) : (
              <>
                <span className="output-success">● {completed ? "Execution completed" : "Execution in progress"}</span>
                <p>{activeStep.message}</p>
                {completed && <code>{'{"status": "success"}'}</code>}
              </>
            )}
          </div>
        </div>

        <div className="execution-metrics">
          <div className="output-heading"><Activity size={15}/> Runtime Metrics</div>
          <div className="metric-row">
            <div><span>Steps completed</span><strong>{current + 1} / {steps.length}</strong></div>
            <div><span>Current function</span><strong>{activeStep ? activeStep.path : "—"}</strong></div>
          </div>
          <div className="metric-row">
            <div><span>Execution state</span><strong>{completed ? "Finished" : playing ? "Running" : "Paused / Ready"}</strong></div>
            <div><span>Branch outcome</span><strong>{current >= 3 ? "TRUE" : "Pending"}</strong></div>
          </div>
        </div>
      </div>

      <div className="replay-footer">
        <span><Circle size={8}/> SAMPLE EXECUTION DATA</span>
        <span>TRACEVERSE · LIVE REPLAY ENGINE</span>
      </div>
    </div>
  );
}
