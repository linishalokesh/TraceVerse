
import { useState } from "react";
import "./ArchitectureMap.css";

const nodes = [
  {
    id: "frontend",
    name: "Frontend",
    type: "Application",
    x: 12,
    y: 35,
    desc: "User interface and client-side logic."
  },
  {
    id: "api",
    name: "API Gateway",
    type: "Routing",
    x: 38,
    y: 35,
    desc: "Receives and routes incoming requests."
  },
  {
    id: "auth",
    name: "Authentication",
    type: "Security",
    x: 65,
    y: 12,
    desc: "Handles login and access control."
  },
  {
    id: "service",
    name: "Core Services",
    type: "Business Logic",
    x: 65,
    y: 55,
    desc: "Processes application operations."
  },
  {
    id: "database",
    name: "Database",
    type: "Storage",
    x: 87,
    y: 35,
    desc: "Stores application data."
  }
];

const connections = [
  ["frontend", "api"],
  ["api", "auth"],
  ["api", "service"],
  ["auth", "database"],
  ["service", "database"]
];

export default function ArchitectureMap() {
  const [selected, setSelected] = useState("api");

  const activeNode = nodes.find((node) => node.id === selected);

  const connectionCount = connections.filter((connection) =>
    connection.includes(selected)
  ).length;

  return (
    <div className="architecture-page">

      <div className="architecture-heading">
        <div>
          <span className="architecture-eyebrow">
            TRACEVERSE / VISUALIZATION
          </span>
          <h1>Architecture Map</h1>
          <p>
            Explore how different components connect across your codebase.
          </p>
        </div>

        <span className="architecture-status">
          <span></span>
          SAMPLE GRAPH
        </span>
      </div>

      <div className="architecture-stats">
        <div>
          <span>MODULES</span>
          <strong>05</strong>
        </div>

        <div>
          <span>CONNECTIONS</span>
          <strong>05</strong>
        </div>

        <div>
          <span>LAYERS</span>
          <strong>04</strong>
        </div>

        <div>
          <span>GRAPH STATUS</span>
          <strong className="ready-text">Ready</strong>
        </div>
      </div>

      <div className="architecture-layout">

        <section className="architecture-canvas">

          <div className="architecture-toolbar">
            <div>
              <span className="toolbar-index">01</span>
              SYSTEM OVERVIEW
            </div>

            <span>05 COMPONENTS / 05 CONNECTIONS</span>
          </div>

          <div className="architecture-graph">

            <svg
              className="architecture-lines"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
            >
              {connections.map(([from, to]) => {
                const a = nodes.find((node) => node.id === from);
                const b = nodes.find((node) => node.id === to);

                return (
                  <line
                    key={from + to}
                    x1={a.x + 5}
                    y1={a.y + 5}
                    x2={b.x + 5}
                    y2={b.y + 5}
                    className={
                      selected === from || selected === to
                        ? "connection active-line"
                        : "connection"
                    }
                  />
                );
              })}
            </svg>

            {nodes.map((node) => (
              <button
                key={node.id}
                className={`architecture-node ${
                  selected === node.id ? "selected-node" : ""
                }`}
                style={{
                  left: `${node.x}%`,
                  top: `${node.y}%`
                }}
                onClick={() => setSelected(node.id)}
              >
                <span className="architecture-node-type">
                  {node.type}
                </span>

                <strong>{node.name}</strong>

                <span className="architecture-node-id">
                  {node.id}
                </span>
              </button>
            ))}

          </div>

          <div className="architecture-legend">
            <span>
              <i className="legend-purple" />
              Application
            </span>

            <span>
              <i className="legend-blue" />
              Services
            </span>

            <span>
              <i className="legend-pink" />
              Data layer
            </span>
          </div>

        </section>

        <aside className="architecture-details">

          <span className="detail-eyebrow">
            COMPONENT DETAILS
          </span>

          {activeNode && (
            <>
              <div className="detail-number">
                COMPONENT / {String(nodes.indexOf(activeNode) + 1).padStart(2, "0")}
              </div>

              <h2>{activeNode.name}</h2>

              <span className="detail-type">
                {activeNode.type}
              </span>

              <p>{activeNode.desc}</p>

              <div className="detail-divider" />

              <span className="detail-eyebrow">
                COMPONENT INFORMATION
              </span>

              <div className="detail-row">
                <span>Component ID</span>
                <strong>{activeNode.id}</strong>
              </div>

              <div className="detail-row">
                <span>Connections</span>
                <strong>{connectionCount}</strong>
              </div>

              <div className="detail-row">
                <span>Status</span>
                <strong className="ready-text">Active</strong>
              </div>
            </>
          )}

          <div className="detail-divider" />

          <span className="detail-eyebrow">
            ALL COMPONENTS
          </span>

          <div className="architecture-component-list">
            {nodes.map((node, index) => (
              <button
                key={node.id}
                className={
                  selected === node.id ? "component-active" : ""
                }
                onClick={() => setSelected(node.id)}
              >
                <span>{String(index + 1).padStart(2, "0")}</span>
                {node.name}
              </button>
            ))}
          </div>

        </aside>

      </div>

      <div className="architecture-note">
        SAMPLE ARCHITECTURE DATA · PROTOTYPE VISUALIZATION
      </div>

    </div>
  );
}
