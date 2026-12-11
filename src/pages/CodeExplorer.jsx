
import { useState } from "react";
import {
  Code2, Network, Search, FileCode2, GitBranch,
  ChevronRight, CircleDot, ArrowRight, Zap,
  Activity, Database, Scan, Braces, Eye,
  ArrowUpRight, Sparkles
} from "lucide-react";
import "./CodeExplorer.css";

const sourceCode = [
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

const nodes = [
  {
    id: "get_user",
    label: "get_user()",
    x: 50,
    y: 10,
    lines: "1–6",
    desc: "Main entry point. Retrieves a user and processes the result.",
    calls: ["find_user", "process_user"],
    type: "ENTRY",
    color: "violet"
  },
  {
    id: "find_user",
    label: "find_user()",
    x: 19,
    y: 43,
    lines: "8–9",
    desc: "Queries the database to retrieve a user by ID.",
    calls: ["database.query"],
    type: "DATABASE",
    color: "cyan"
  },
  {
    id: "process_user",
    label: "process_user()",
    x: 70,
    y: 43,
    lines: "11–13",
    desc: "Validates user data before formatting the response.",
    calls: ["validate_user", "format_response"],
    type: "PROCESS",
    color: "pink"
  },
  {
    id: "validate_user",
    label: "validate_user()",
    x: 45,
    y: 77,
    lines: "15–16",
    desc: "Checks whether the user account is active.",
    calls: [],
    type: "VALIDATION",
    color: "green"
  },
  {
    id: "format_response",
    label: "format_response()",
    x: 86,
    y: 77,
    lines: "18–19",
    desc: "Creates the final response object.",
    calls: [],
    type: "OUTPUT",
    color: "orange"
  },
];

const edges = [
  ["get_user", "find_user"],
  ["get_user", "process_user"],
  ["process_user", "validate_user"],
  ["process_user", "format_response"],
];

export default function CodeExplorer() {
  const [selected, setSelected] = useState("get_user");
  const [activeLine, setActiveLine] = useState(1);
  const [search, setSearch] = useState("");
  const [showAll, setShowAll] = useState(false);

  const current = nodes.find(n => n.id === selected);

  const visibleNodes = nodes.filter(n =>
    n.label.toLowerCase().includes(search.toLowerCase())
  );

  const selectNode = (node) => {
    setSelected(node.id);
    setActiveLine(Number(node.lines.split("–")[0]));
  };

  const isConnected = (from, to) =>
    selected === from || selected === to;

  return (
    <div className="explorer-page">

      <div className="explorer-heading">
        <div>
          <div className="explorer-eyebrow">
            <span className="eyebrow-pulse" />
            TRACEVERSE / CODE INTELLIGENCE
          </div>
          <h1>Code <span>Explorer.</span></h1>
          <p>See the structure behind every function. Explore how your code thinks.</p>
        </div>

        <button
          className={`explorer-analyze ${showAll ? "analyze-active" : ""}`}
          onClick={() => setShowAll(!showAll)}
        >
          <Sparkles size={15} />
          {showAll ? "Hide insights" : "Analyze structure"}
          <ArrowUpRight size={14} />
        </button>
      </div>

      <div className="explorer-stats">
        <div className="explorer-stat">
          <div className="stat-icon violet"><Braces size={16} /></div>
          <div><span>FUNCTIONS</span><strong>05</strong></div>
        </div>
        <div className="explorer-stat">
          <div className="stat-icon cyan"><Network size={16} /></div>
          <div><span>CONNECTIONS</span><strong>04</strong></div>
        </div>
        <div className="explorer-stat">
          <div className="stat-icon pink"><Activity size={16} /></div>
          <div><span>ACTIVE SYMBOL</span><strong>{current.id}</strong></div>
        </div>
        <div className="explorer-stat status-stat">
          <div className="stat-icon green"><Scan size={16} /></div>
          <div><span>WORKSPACE</span><strong>Sample project</strong></div>
        </div>
      </div>

      <div className="explorer-toolbar">
        <div className="file-breadcrumb">
          <div className="file-icon"><FileCode2 size={15} /></div>
          <span>e-commerce-api</span>
          <ChevronRight size={13} />
          <strong>main.py</strong>
        </div>
        <div className="toolbar-right">
          <span className="python-label">PYTHON 3.12</span>
          <span className="parsed-label"><span /> SAMPLE GRAPH</span>
        </div>
      </div>

      <div className="explorer-workspace">

        <section className="code-panel">
          <div className="panel-title">
            <div>
              <Code2 size={16} />
              <strong>Source Code</strong>
              <span className="panel-subtitle">/ main.py</span>
            </div>
            <span className="editor-indicator"><span /> EDITOR</span>
          </div>

          <div className="editor-tabs">
            <div className="editor-tab active-tab">
              <span className="python-tab-dot">Py</span>
              main.py
              <CircleDot size={9} />
            </div>
            <div className="editor-tab muted-tab">+</div>
          </div>

          <div className="code-content">
            <div className="code-minimap">
              {sourceCode.map((line, i) => (
                <div
                  key={i}
                  className={`minimap-line ${activeLine === i + 1 ? "minimap-active" : ""}`}
                  style={{ width: `${Math.max(12, Math.min(90, line.length * 2.5))}%` }}
                />
              ))}
            </div>

            <div className="code-lines">
              {sourceCode.map((line, i) => {
                const lineNumber = i + 1;
                const selectedLines = current.lines.split("–").map(Number);
                const highlighted =
                  lineNumber >= selectedLines[0] &&
                  lineNumber <= selectedLines[1];

                return (
                  <div
                    key={i}
                    className={`code-line ${highlighted ? "selected-code-line" : ""} ${activeLine === lineNumber ? "active-code-line" : ""}`}
                    onClick={() => setActiveLine(lineNumber)}
                  >
                    <span className="line-number">{String(lineNumber).padStart(2, "0")}</span>
                    <code>{line || " "}</code>
                    {activeLine === lineNumber && <span className="line-marker" />}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="code-footer">
            <span><CircleDot size={10} /> Python</span>
            <span>19 lines <i /> UTF-8 <i /> LF</span>
          </div>
        </section>

        <section className="graph-panel">
          <div className="panel-title graph-title">
            <div>
              <Network size={16} />
              <strong>Dependency Graph</strong>
              <span className="live-tag">LIVE VIEW</span>
            </div>
            <span className="graph-count">01 / 05 SELECTED</span>
          </div>

          <div className="graph-toolbar">
            <div className="graph-search">
              <Search size={14} />
              <input
                placeholder="Search functions..."
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
              <span>/</span>
            </div>
            <div className="graph-toolbar-icon"><Eye size={14} /></div>
          </div>

          <div className="graph-canvas">
            <div className="graph-orbit orbit-one" />
            <div className="graph-orbit orbit-two" />
            <div className="graph-glow" />

            <svg className="graph-lines" viewBox="0 0 100 100" preserveAspectRatio="none">
              {edges.map(([from, to]) => {
                const a = nodes.find(n => n.id === from);
                const b = nodes.find(n => n.id === to);
                const connected = isConnected(from, to);

                return (
                  <g key={`${from}-${to}`}>
                    <path
                      d={`M ${a.x} ${a.y + 8} C ${a.x} ${a.y + 20}, ${b.x} ${b.y - 15}, ${b.x} ${b.y}`}
                      className={connected ? "edge-active" : "edge"}
                    />
                    {connected && (
                      <path
                        d={`M ${a.x} ${a.y + 8} C ${a.x} ${a.y + 20}, ${b.x} ${b.y - 15}, ${b.x} ${b.y}`}
                        className="edge-pulse"
                      />
                    )}
                  </g>
                );
              })}
            </svg>

            {visibleNodes.map(node => (
              <button
                key={node.id}
                className={`graph-node node-${node.color} ${selected === node.id ? "node-selected" : ""}`}
                style={{ left: `${node.x}%`, top: `${node.y}%` }}
                onClick={() => selectNode(node)}
              >
                <span className="node-topline">
                  <GitBranch size={12} />
                  <span>{node.type}</span>
                  <span className="node-status" />
                </span>
                <strong>{node.label}</strong>
                <span className="node-lines">LINES {node.lines}</span>
              </button>
            ))}

            {visibleNodes.length === 0 && (
              <p className="empty-graph">No matching functions found.</p>
            )}

            <div className="graph-legend">
              <span><i className="legend-selected" /> Selected</span>
              <span><i className="legend-connected" /> Connected</span>
              <span><i className="legend-muted" /> Other</span>
            </div>
            <div className="canvas-coordinates">GRAPH / 001</div>
          </div>

          <div className="node-details">
            <div className="details-heading">
              <div><span className="details-icon"><GitBranch size={13} /></span> FUNCTION INTELLIGENCE</div>
              <span className="symbol-tag">SYMBOL · {current.type}</span>
            </div>

            <div className="function-name-row">
              <div>
                <h3>{current.label}</h3>
                <p>{current.desc}</p>
              </div>
              <span className="function-number">#{String(nodes.indexOf(current) + 1).padStart(2, "0")}</span>
            </div>

            <div className="detail-meta">
              <div>
                <span>SOURCE RANGE</span>
                <strong>{current.lines}</strong>
              </div>
              <div>
                <span>OUTGOING CALLS</span>
                <strong>{String(current.calls.length).padStart(2, "0")}</strong>
              </div>
              <div>
                <span>NODE TYPE</span>
                <strong>{current.type}</strong>
              </div>
            </div>

            
<div className="calls-list">
  <span>CONNECTED FUNCTIONS</span>
  <div className="calls-items">
    {[
      ...current.calls,
      ...nodes
        .filter(node => node.calls.includes(current.id))
        .map(node => node.id)
    ].filter((id, index, arr) => arr.indexOf(id) === index).length ? (
      [
        ...current.calls,
        ...nodes
          .filter(node => node.calls.includes(current.id))
          .map(node => node.id)
      ]
        .filter((id, index, arr) => arr.indexOf(id) === index)
        .map(id => {
          const target = nodes.find(node => node.id === id);

          return (
            <button
              key={id}
              className="connection-button"
              onClick={() => selectNode(target)}
            >
              <ArrowRight size={11} />
              {target.label}
            </button>
          );
        })
    ) : (
      <p>No connected functions detected.</p>
    )}
  </div>
</div>


            {showAll && (
              <div className="insight-note">
                <Sparkles size={14} />
                <div>
                  <strong>Structure insight</strong>
                  <p>This sample function has {current.calls.length} outgoing connection{current.calls.length === 1 ? "" : "s"}. Select another node to inspect its relationships.</p>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      <div className="explorer-bottom">
        <div><span className="bottom-dot" /> Sample workspace active <span className="bottom-divider">/</span> 5 symbols mapped</div>
        <span>TRACEVERSE <i>✳</i> CODE INTELLIGENCE ENGINE</span>
      </div>
    </div>
  );
}
