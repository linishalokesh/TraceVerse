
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

const positions = {
  get_user: { left: "50%", top: "8%" },
  find_user: { left: "17%", top: "43%" },
  process_user: { left: "72%", top: "43%" },
  validate_user: { left: "45%", top: "79%" },
  format_response: { left: "87%", top: "79%" }
};

export default function ImpactAnalysis() {
  const [selected, setSelected] = useState("validate_user");
  const [search, setSearch] = useState("");

  const changed = functions.find(fn => fn.id === selected);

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
  const impacted = functions.filter(fn => affected.has(fn.id));

  const visible = functions.filter(fn =>
    fn.name.toLowerCase().includes(search.toLowerCase())
  );

  const risk = impacted.length >= 2
    ? "High"
    : impacted.length === 1
      ? "Medium"
      : "Low";

  const isRelated = id => id === selected || affected.has(id);

  return (
    <div className="impact-page">

      {/* HEADER */}

      <header className="impact-heading">
        <div>
          <div className="impact-eyebrow">
            <ShieldAlert size={13} />
            CODE INTELLIGENCE / CHANGE ANALYSIS
          </div>
          <h1>Impact Analysis<span>.</span></h1>
          <p>Understand what a change touches before it reaches production.</p>
        </div>

        <div className="impact-status">
          <Activity size={14} />
          DEPENDENCY ANALYSIS
        </div>
      </header>

      {/* SUMMARY */}

      <section className="impact-summary">

        <div className="impact-summary-card impact-selected-card">
          <span>CHANGE TARGET</span>
          <strong>{changed.name}</strong>
          <small>{changed.file} · Lines {changed.line}</small>
        </div>

        <div className="impact-summary-card">
          <span>DEPENDENT FUNCTIONS</span>
          <strong>{impacted.length.toString().padStart(2, "0")}</strong>
          <small>Direct and indirect impact</small>
        </div>

        <div className="impact-summary-card">
          <span>ESTIMATED CHANGE RISK</span>
          <strong className={`risk-${risk.toLowerCase()}`}>{risk.toUpperCase()}</strong>
          <small>Based on dependency count</small>
        </div>

        <div className="impact-summary-card">
          <span>PROJECT FUNCTIONS</span>
          <strong>{functions.length.toString().padStart(2, "0")}</strong>
          <small>In the sample dependency graph</small>
        </div>

      </section>

      {/* MAIN LAYOUT */}

      <div className="impact-layout">

        {/* FUNCTION SELECTOR */}

        <section className="impact-selector">

          <div className="impact-panel-heading">
            <div>
              <FileCode2 size={15} />
              <strong>Change target</strong>
            </div>
            <span>01 / SELECT</span>
          </div>

          <div className="impact-search">
            <Search size={14} />
            <input
              placeholder="Find a function..."
              value={search}
              onChange={event => setSearch(event.target.value)}
            />
          </div>

          <div className="function-options">
            {visible.map(fn => (
              <button
                key={fn.id}
                className={`function-option ${selected === fn.id ? "function-option-active" : ""}`}
                onClick={() => setSelected(fn.id)}
              >
                <div className="function-option-icon">
                  <GitBranch size={14} />
                </div>

                <div className="function-option-info">
                  <strong>{fn.name}</strong>
                  <span>{fn.file} · Lines {fn.line}</span>
                </div>

                {selected === fn.id && (
                  <CheckCircle2 size={15} className="function-selected-icon" />
                )}
              </button>
            ))}

            {visible.length === 0 && (
              <p className="impact-empty">No matching functions found.</p>
            )}
          </div>

          <div className="change-description">
            <span>SELECTED FUNCTION / DETAILS</span>
            <h3>{changed.name}</h3>
            <p>{changed.description}</p>

            <div className="description-meta">
              <Layers size={13} />
              {changed.dependsOn.length} direct dependencies
            </div>
          </div>

        </section>

        {/* DEPENDENCY GRAPH */}

        <section className="impact-graph-panel">

          <div className="impact-panel-heading">
            <div>
              <GitBranch size={15} />
              <strong>Dependency map</strong>
            </div>
            <span>02 / RELATIONSHIPS</span>
          </div>

          <div className="impact-legend">
            <span><i className="legend-target" /> Change target</span>
            <span><i className="legend-affected" /> Affected</span>
            <span><i className="legend-normal" /> Unaffected</span>
          </div>

          <div className="impact-graph">

            <svg viewBox="0 0 100 100" preserveAspectRatio="none">
              {relationships.map(([from, to]) => {
                const a = {
                  get_user: [50, 12],
                  find_user: [17, 48],
                  process_user: [72, 48],
                  validate_user: [45, 84],
                  format_response: [87, 84]
                };

                const start = a[from];
                const end = a[to];
                const active = isRelated(from) && isRelated(to);

                return (
                  <line
                    key={`${from}-${to}`}
                    x1={start[0]}
                    y1={start[1] + 5}
                    x2={end[0]}
                    y2={end[1]}
                    className={active ? "impact-edge-active" : "impact-edge"}
                  />
                );
              })}
            </svg>

            {functions.map(fn => {
              const isTarget = selected === fn.id;
              const isAffected = affected.has(fn.id);

              return (
                <button
                  key={fn.id}
                  style={positions[fn.id]}
                  onClick={() => setSelected(fn.id)}
                  className={`impact-node ${isTarget ? "impact-node-target" : isAffected ? "impact-node-affected" : ""}`}
                >
                  <GitBranch size={13} />
                  <strong>{fn.name}</strong>
                  <span>
                    {isTarget
                      ? "CHANGE TARGET"
                      : isAffected
                        ? "AFFECTED"
                        : "UNAFFECTED"}
                  </span>
                </button>
              );
            })}

          </div>

          <div className="impact-note">
            <AlertTriangle size={15} />
            <span>
              Changing <strong>{changed.name}</strong> may affect{" "}
              <strong>{impacted.length}</strong> other function(s).
            </span>
          </div>

        </section>

      </div>

      {/* AFFECTED COMPONENTS */}

      <section className="affected-section">

        <div className="affected-heading">
          <div>
            <div className="impact-eyebrow">DOWNSTREAM DEPENDENCIES</div>
            <h2>Potentially affected components</h2>
            <p>Functions that depend directly or indirectly on the selected target.</p>
          </div>

          <span>{impacted.length.toString().padStart(2, "0")} COMPONENTS</span>
        </div>

        {impacted.length === 0 ? (
          <div className="no-impact">
            <CheckCircle2 size={22} />
            <strong>No dependent functions detected.</strong>
            <p>This function has no upstream dependencies in the sample graph.</p>
          </div>
        ) : (
          <div className="affected-list">
            {impacted.map(fn => (
              <div className="affected-item" key={fn.id}>

                <div className="affected-icon">
                  <AlertTriangle size={15} />
                </div>

                <div className="affected-info">
                  <strong>{fn.name}</strong>
                  <span>{fn.file} · Lines {fn.line}</span>
                </div>

                <span className="affected-tag">POTENTIAL IMPACT</span>

                <button
                  className="affected-open"
                  onClick={() => setSelected(fn.id)}
                  title={`Analyze ${fn.name}`}
                >
                  <ArrowRight size={15} />
                </button>

              </div>
            ))}
          </div>
        )}

      </section>

      <footer className="impact-footer">
        <span><Zap size={12} /> SAMPLE DEPENDENCY DATA</span>
        <span>TRACEVERSE / IMPACT MODULE</span>
      </footer>

    </div>
  );
}
