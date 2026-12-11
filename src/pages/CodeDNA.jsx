
import { useState } from "react";
import {
  Dna,
  Layers3,
  ShieldCheck,
  ArrowUpRight
} from "lucide-react";
import "./CodeDNA.css";

const repositories = [
  {
    name: "e-commerce-api",
    language: "JavaScript",
    files: 128,
    modules: 12,
    dependencies: 34,
    complexity: 68,
    health: 82,
    stack: ["React", "Node.js", "Express", "MongoDB"],
    structure: [
      { name: "Frontend", value: 82 },
      { name: "Backend", value: 94 },
      { name: "Database", value: 56 },
      { name: "Utilities", value: 38 },
      { name: "Authentication", value: 67 },
      { name: "Services", value: 73 },
      { name: "Routes", value: 48 },
      { name: "Components", value: 88 },
      { name: "Middleware", value: 42 },
      { name: "Config", value: 30 },
      { name: "Tests", value: 58 },
      { name: "Assets", value: 24 }
    ]
  },
  {
    name: "student-management",
    language: "Java",
    files: 86,
    modules: 9,
    dependencies: 21,
    complexity: 45,
    health: 91,
    stack: ["Java", "Spring Boot", "MySQL"],
    structure: [
      { name: "Controllers", value: 78 },
      { name: "Services", value: 88 },
      { name: "Models", value: 62 },
      { name: "Repositories", value: 72 },
      { name: "Security", value: 46 },
      { name: "Config", value: 32 },
      { name: "Utilities", value: 28 },
      { name: "Tests", value: 54 },
      { name: "Resources", value: 38 }
    ]
  },
  {
    name: "payment-service",
    language: "Python",
    files: 64,
    modules: 7,
    dependencies: 18,
    complexity: 76,
    health: 74,
    stack: ["Python", "FastAPI", "PostgreSQL"],
    structure: [
      { name: "API", value: 90 },
      { name: "Payments", value: 96 },
      { name: "Validation", value: 72 },
      { name: "Database", value: 64 },
      { name: "Security", value: 82 },
      { name: "Services", value: 58 },
      { name: "Tests", value: 42 }
    ]
  }
];

export default function CodeDNA() {
  const [selected, setSelected] = useState(0);
  const [view, setView] = useState("structure");
  const [selectedModule, setSelectedModule] = useState(null);

  const repo = repositories[selected];

  const metrics = [
    {
      label: "Source files",
      value: repo.files,
      note: "Files in repository"
    },
    {
      label: "Modules",
      value: repo.modules,
      note: "Identified sections"
    },
    {
      label: "Dependencies",
      value: repo.dependencies,
      note: "Connected packages"
    },
    {
      label: "Complexity",
      value: `${repo.complexity}/100`,
      note: "Illustrative score"
    }
  ];

  const changeRepository = (value) => {
    setSelected(Number(value));
    setSelectedModule(null);
  };

  return (
    <main className="dna-page">

      {/* HEADER */}
      <header className="dna-header">
        <div>
          <div className="dna-eyebrow">
            <Dna size={15} />
            REPOSITORY INTELLIGENCE
          </div>

          <h1>
            Code <span>DNA.</span>
          </h1>

          <p className="dna-subtitle">
            Every codebase has a structure. Discover its fingerprint.
          </p>
        </div>

        <div className="dna-selector">
          <label>REPOSITORY</label>

          <select
            value={selected}
            onChange={(e) => changeRepository(e.target.value)}
          >
            {repositories.map((item, index) => (
              <option value={index} key={item.name}>
                {item.name}
              </option>
            ))}
          </select>
        </div>
      </header>

      {/* REPOSITORY INTRO */}
      <section className="dna-intro">
        <div>
          <span className="dna-kicker">
            REPOSITORY FINGERPRINT
          </span>

          <h2>{repo.name}</h2>

          <p>
            A visual snapshot of this repository's architecture,
            modules and structural characteristics.
          </p>
        </div>

        <div className="dna-language">
          <span>PRIMARY LANGUAGE</span>
          <strong>{repo.language}</strong>
        </div>
      </section>

      {/* METRICS */}
      <section className="dna-metrics">
        {metrics.map((metric) => (
          <div className="dna-metric" key={metric.label}>
            <span>{metric.label}</span>
            <strong>{metric.value}</strong>
            <small>{metric.note}</small>
          </div>
        ))}
      </section>

      {/* MAIN CONTENT */}
      <section className="dna-main-grid">

        {/* FINGERPRINT */}
        <div className="dna-panel dna-fingerprint">

          <div className="dna-panel-heading">
            <div>
              <span className="dna-kicker">
                01 / VISUAL IDENTITY
              </span>

              <h3>Structural fingerprint</h3>
            </div>

            <span className="dna-sample-label">
              SAMPLE DATA
            </span>
          </div>

          <div className="dna-view-switch">
            <button
              className={view === "structure" ? "active" : ""}
              onClick={() => setView("structure")}
            >
              Structure
            </button>

            <button
              className={view === "density" ? "active" : ""}
              onClick={() => setView("density")}
            >
              Density
            </button>
          </div>

          <div className="dna-visual">
            {repo.structure.map((item) => (
              <button
                key={item.name}
                className={`dna-cell ${
                  item.value > 75 ? "high" : ""
                } ${
                  selectedModule?.name === item.name
                    ? "selected"
                    : ""
                }`}
                style={{
                  "--dna-strength": `${
                    view === "structure"
                      ? item.value
                      : 100 - item.value
                  }%`
                }}
                onClick={() => setSelectedModule(item)}
                title={`Select ${item.name}`}
              >
                <div className="dna-cell-fill" />
                <span>{item.name}</span>
                <small>{item.value}</small>
              </button>
            ))}
          </div>

          <div className="dna-visual-caption">
            <span>LOWER STRUCTURAL WEIGHT</span>
            <span>HIGHER STRUCTURAL WEIGHT</span>
          </div>

          {selectedModule && (
            <div className="dna-module-detail">
              <div>
                <span>SELECTED MODULE</span>
                <strong>{selectedModule.name}</strong>
              </div>

              <div>
                <span>STRUCTURAL WEIGHT</span>
                <strong>{selectedModule.value}/100</strong>
              </div>

              <button
                onClick={() => setSelectedModule(null)}
              >
                Clear selection ×
              </button>
            </div>
          )}
        </div>

        {/* HEALTH */}
        <div className="dna-panel dna-health">

          <div className="dna-panel-heading">
            <div>
              <span className="dna-kicker">
                02 / CODE CONDITION
              </span>

              <h3>Health indicator</h3>
            </div>

            <ShieldCheck size={19} />
          </div>

          <div className="dna-score">
            <strong>{repo.health}</strong>
            <span>/ 100</span>
          </div>

          <div className="dna-score-track">
            <div style={{ width: `${repo.health}%` }} />
          </div>

          <p>
            Illustrative repository health score. Actual scoring
            requires code analysis.
          </p>

          <div className="dna-health-row">
            <span>Structural complexity</span>
            <strong>{repo.complexity}/100</strong>
          </div>

          <div className="dna-health-row">
            <span>Module count</span>
            <strong>{repo.modules}</strong>
          </div>

          <div className="dna-health-row">
            <span>Dependency count</span>
            <strong>{repo.dependencies}</strong>
          </div>
        </div>
      </section>

      {/* TECHNOLOGY PROFILE */}
      <section className="dna-panel dna-stack-panel">

        <div className="dna-panel-heading">
          <div>
            <span className="dna-kicker">
              03 / TECHNOLOGY PROFILE
            </span>

            <h3>Technology fingerprint</h3>
          </div>

          <Layers3 size={19} />
        </div>

        <div className="dna-stack">
          {repo.stack.map((technology, index) => (
            <div
              className="dna-stack-item"
              key={technology}
            >
              <span className="dna-stack-index">
                {String(index + 1).padStart(2, "0")}
              </span>

              <strong>{technology}</strong>

              <ArrowUpRight size={15} />
            </div>
          ))}
        </div>
      </section>

      {/* FOOTER */}
      <footer className="dna-footer">
        <span>TRACEVERSE / CODE DNA</span>
        <span>DEMO REPOSITORY DATA · NOT LIVE ANALYSIS</span>
      </footer>

    </main>
  );
}
