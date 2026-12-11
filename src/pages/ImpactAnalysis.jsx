
import { useState } from "react";
import {
  ShieldAlert, Search, GitBranch, AlertTriangle,
  CheckCircle2, ArrowRight, Layers, Activity,
  FileCode2, Zap
} from "lucide-react";
import "./ImpactAnalysis.css";

const functions = [
  {
    id: "get_user",
    name: "get_user()",
    file: "main.py",
    line: "1–6",
    description: "Main entry point that retrieves and processes user information.",
    dependsOn: ["find_user", "process_user"],
    risk: "High"
  },
  {
    id: "find_user",
    name: "find_user()",
    file: "main.py",
    line: "8–9",
    description: "Fetches user information from the database.",
    dependsOn: [],
    risk: "Low"
  },
  {
    id: "process_user",
    name: "process_user()",
    file: "main.py",
    line: "11–13",
    description: "Validates user data and formats the final response.",
    dependsOn: ["validate_user", "format_response"],
    risk: "High"
  },
  {
    id: "validate_user",
    name: "validate_user()",
    file: "main.py",
    line: "15–16",
    description: "Checks whether a user account is active.",
    dependsOn: [],
    risk: "Medium"
  },
  {
    id: "format_response",
    name: "format_response()",
    file: "main.py",
    line: "18–19",
    description: "Generates the final response object.",
    dependsOn: [],
    risk: "Low"
  }
];

const relationships = [
  ["get_user", "find_user"],
  ["get_user", "process_user"],
  ["process_user", "validate_user"],
  ["process_user", "format_response"]
];

export default function ImpactAnalysis() {
  const [selected, setSelected] = useState("validate_user");
  const [search, setSearch] = useState("");

  const changed = functions.find(f => f.id === selected);

  // Find all functions that depend directly or indirectly on the selected function.
  const getAffected = (id, found = new Set()) => {
    functions.forEach(fn => {
      if (fn.dependsOn.includes(id) && !found.has(fn.id)) {
        found.add(fn.id);
        getAffected(fn.id, found);
      }
    });
    return found;
  };

  const affected = getAffected(selected);
  const impacted = functions.filter(f => affected.has(f.id));
  const visible = functions.filter(f =>
    f.name.toLowerCase().includes(search.toLowerCase())
  );

  const isRelated = (id) => id === selected || affected.has(id);

  const risk = impacted.length >= 2 ? "High" : impacted.length === 1 ? "Medium" : "Low";

  return (
    <div className="impact-page">
      <div className="impact-heading">
        <div>
          <div className="impact-eyebrow">
            <ShieldAlert size={13}/> CODE INTELLIGENCE / CHANGE ANALYSIS
          </div>
          <h1>Impact Analysis</h1>
          <p>Understand what breaks before changing a single line of code.</p>
        </div>
        <div className="impact-status">
          <Activity size={14}/> DEPENDENCY ANALYZER
        </div>
      </div>

      <div className="impact-summary">
        <div className="impact-summary-card">
          <span>SELECTED FUNCTION</span>
          <strong>{changed.name}</strong>
          <small>{changed.file} · Lines {changed.line}</small>
        </div>
        <div className="impact-summary-card">
          <span>DIRECT & INDIRECT IMPACT</span>
          <strong>{impacted.length}</strong>
          <small>Potentially affected functions</small>
        </div>
        <div className="impact-summary-card">
          <span>CHANGE RISK</span>
          <strong className={`risk-${risk.toLowerCase()}`}>{risk}</strong>
          <small>Based on dependency count</small>
        </div>
        <div className="impact-summary-card">
          <span>TOTAL FUNCTIONS</span>
          <strong>{functions.length}</strong>
          <small>Analyzed in this project</small>
        </div>
      </div>

      <div className="impact-layout">
        <section className="impact-selector">
          <div className="impact-panel-heading">
            <div><FileCode2 size={16}/> <strong>Choose a function</strong></div>
            <span>CHANGE TARGET</span>
          </div>

          <div className="impact-search">
            <Search size={14}/>
            <input
              placeholder="Search functions..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>

          <div className="function-options">
            {visible.map(fn => (
              <button
                key={fn.id}
                className={`function-option ${selected === fn.id ? "function-option-active" : ""}`}
                onClick={() => setSelected(fn.id)}
              >
                <div className="function-option-icon"><GitBranch size={15}/></div>
                <div>
                  <strong>{fn.name}</strong>
                  <span>{fn.file} · Lines {fn.line}</span>
                </div>
                {selected === fn.id && <CheckCircle2 size={16}/>}
              </button>
            ))}
            {visible.length === 0 && <p className="impact-empty">No functions found.</p>}
          </div>

          <div className="change-description">
            <span>SELECTED FUNCTION DETAILS</span>
            <h3>{changed.name}</h3>
            <p>{changed.description}</p>
            <div><Layers size={13}/> {changed.dependsOn.length} direct dependencies</div>
          </div>
        </section>

        <section className="impact-graph-panel">
          <div className="impact-panel-heading">
            <div><GitBranch size={16}/> <strong>Dependency Blast Radius</strong></div>
            <span>LIVE VISUALIZATION</span>
          </div>

          <div className="impact-legend">
            <span><i className="legend-target"/> Changed function</span>
            <span><i className="legend-affected"/> Affected function</span>
            <span><i className="legend-normal"/> Unaffected</span>
          </div>

          <div className="impact-graph">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none">
              {relationships.map(([from, to]) => {
                const positions = {
                  get_user: [50, 12],
                  find_user: [17, 48],
                  process_user: [72, 48],
                  validate_user: [45, 84],
                  format_response: [87, 84]
                };
                const a = positions[from];
                const b = positions[to];
                const active = isRelated(from) && isRelated(to);
                return (
                  <line
                    key={from + to}
                    x1={a[0]} y1={a[1] + 5}
                    x2={b[0]} y2={b[1]}
                    className={active ? "impact-edge-active" : "impact-edge"}
                  />
                );
              })}
            </svg>

            {functions.map(fn => {
              const positions = {
                get_user: { left: "50%", top: "8%" },
                find_user: { left: "17%", top: "43%" },
                process_user: { left: "72%", top: "43%" },
                validate_user: { left: "45%", top: "79%" },
                format_response: { left: "87%", top: "79%" }
              };

              return (
                <button
                  key={fn.id}
                  style={positions[fn.id]}
                  onClick={() => setSelected(fn.id)}
                  className={`impact-node ${selected === fn.id ? "impact-node-target" : affected.has(fn.id) ? "impact-node-affected" : ""}`}
                >
                  <GitBranch size={13}/>
                  <strong>{fn.name}</strong>
                  <span>{selected === fn.id ? "CHANGE TARGET" : affected.has(fn.id) ? "AFFECTED" : "UNAFFECTED"}</span>
                </button>
              );
            })}
          </div>

          <div className="impact-note">
            <AlertTriangle size={15}/>
            <span>Changing <strong>{changed.name}</strong> may affect {impacted.length} other function(s).</span>
          </div>
        </section>
      </div>

      <section className="affected-section">
        <div className="affected-heading">
          <div>
            <h2>Potentially Affected Components</h2>
            <p>Functions that depend directly or indirectly on your selected function.</p>
          </div>
          <span>{impacted.length} COMPONENTS</span>
        </div>

        {impacted.length === 0 ? (
          <div className="no-impact">
            <CheckCircle2 size={22}/>
            <strong>No dependent functions detected.</strong>
            <p>This function has no upstream dependencies in the sample graph.</p>
          </div>
        ) : (
          <div className="affected-list">
            {impacted.map(fn => (
              <div className="affected-item" key={fn.id}>
                <div className="affected-icon"><AlertTriangle size={16}/></div>
                <div className="affected-info">
                  <strong>{fn.name}</strong>
                  <span>{fn.file} · Lines {fn.line}</span>
                </div>
                <span className="affected-tag">Potential impact</span>
                <ArrowRight size={15}/>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="impact-footer">
        <span><Zap size={12}/> ANALYSIS BASED ON SAMPLE DEPENDENCY DATA</span>
        <span>TRACEVERSE · IMPACT ENGINE</span>
      </div>
    </div>
  );
}
