
import { useState } from "react";
import "./Reports.css";

const reportTypes = [
  {
    title: "Code Analysis Report",
    description: "Functions, dependencies, complexity and code structure.",
    details: [
      "Code structure",
      "Function breakdown",
      "Complexity overview"
    ]
  },
  {
    title: "Architecture Report",
    description: "Module relationships and application architecture.",
    details: [
      "Module overview",
      "Dependency connections",
      "Architecture diagram"
    ]
  },
  {
    title: "Execution Report",
    description: "Execution flow, replay activity and runtime insights.",
    details: [
      "Execution steps",
      "Runtime metrics",
      "Output summary"
    ]
  },
  {
    title: "Security & Impact Report",
    description: "Detected issues, warnings and potential code impact.",
    details: [
      "Detected issues",
      "Impact analysis",
      "Suggested improvements"
    ]
  }
];

export default function Reports() {
  const [selected, setSelected] = useState(0);
  const [format, setFormat] = useState("TXT");
  const [generated, setGenerated] = useState(false);

  const report = reportTypes[selected];

  const downloadReport = () => {
    const content = `
TRACEVERSE
${report.title.toUpperCase()}
==========================================

Generated: ${new Date().toLocaleString()}

PROJECT OVERVIEW
Project: Sample Application
Platform: Traceverse Code Intelligence
Analysis Status: Prototype Preview

REPORT DETAILS
${report.details.map((item, index) => `${index + 1}. ${item}`).join("\n")}

SUMMARY
This report is generated using Traceverse prototype sample data.
It demonstrates how code analysis insights can be organized
into an exportable project report.

NOTE
This is a demonstration report. It does not represent
a real analysis of uploaded source code.
`;

    const mimeType =
      format === "TXT" ? "text/plain" : "text/markdown";

    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `traceverse-${report.title
      .toLowerCase()
      .replaceAll(" ", "-")}.${format.toLowerCase()}`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);
    setGenerated(true);
  };

  return (
    <div className="reports-page">

      {/* HEADER */}

      <div className="reports-header">
        <div>
          <span className="reports-eyebrow">
            TRACEVERSE / DOCUMENTATION
          </span>

          <h1>Exportable Reports</h1>

          <p>
            Generate and export structured insights from your codebase.
          </p>
        </div>

        <div className="reports-header-meta">
          REPORT CENTER <span>04 TEMPLATES</span>
        </div>
      </div>

      {/* SUMMARY */}

      <div className="reports-summary">
        <div>
          <span>AVAILABLE TEMPLATES</span>
          <strong>04</strong>
        </div>

        <div>
          <span>EXPORT FORMATS</span>
          <strong>02</strong>
        </div>

        <div>
          <span>REPORT STATUS</span>
          <strong className="reports-ready">Ready to generate</strong>
        </div>
      </div>

      {/* MAIN LAYOUT */}

      <div className="reports-layout">

        {/* REPORT SELECTION */}

        <section className="reports-templates">

          <div className="reports-section-heading">
            <div>
              <span className="reports-section-index">01 / SELECTION</span>
              <h2>Choose a report</h2>
              <p>Select the insights you want to export.</p>
            </div>
          </div>

          <div className="report-template-list">
            {reportTypes.map((item, index) => (
              <button
                key={item.title}
                className={`report-template ${
                  selected === index ? "active" : ""
                }`}
                onClick={() => {
                  setSelected(index);
                  setGenerated(false);
                }}
              >
                <span className="template-number">
                  0{index + 1}
                </span>

                <div className="report-template-content">
                  <strong>{item.title}</strong>
                  <span>{item.description}</span>
                </div>

                <span className="template-arrow">
                  {selected === index ? "●" : "↗"}
                </span>
              </button>
            ))}
          </div>

          <div className="reports-selection-note">
            <span>SELECTED TEMPLATE</span>
            <strong>{report.title}</strong>
            <p>
              {report.details.length} sections included in this report.
            </p>
          </div>

        </section>

        {/* REPORT PREVIEW */}

        <section className="report-preview">

          <div className="report-preview-heading">
            <div>
              <span className="reports-section-index">02 / PREVIEW</span>
              <h2>Document preview</h2>
            </div>

            <span className="preview-format">A4 / DOCUMENT</span>
          </div>

          <div className="report-document">

            <div className="document-brand">
              <strong>TRACEVERSE<span>.</span></strong>
              <span>CODE INTELLIGENCE PLATFORM</span>
            </div>

            <div className="document-rule" />

            <span className="document-tag">
              PROJECT ANALYTICS / REPORT
            </span>

            <h2>{report.title}</h2>

            <p className="document-description">
              {report.description}
            </p>

            <div className="document-meta">
              <div>
                <span>PROJECT</span>
                <strong>Sample Application</strong>
              </div>

              <div>
                <span>GENERATED</span>
                <strong>{new Date().toLocaleDateString()}</strong>
              </div>
            </div>

            <div className="document-rule" />

            <h3>Report contents</h3>

            {report.details.map((item, index) => (
              <div className="document-detail" key={item}>
                <span>0{index + 1}</span>
                <strong>{item}</strong>
                <span className="document-included">INCLUDED</span>
              </div>
            ))}

            <div className="document-summary">
              <span>REPORT SUMMARY</span>
              <p>
                This document provides a structured overview of
                {` ${report.title.toLowerCase()} `}using the available
                Traceverse prototype data.
              </p>
            </div>

            <div className="document-footer">
              <span>TRACEVERSE / CODE INTELLIGENCE</span>
              <span>PROTOTYPE EDITION</span>
            </div>

          </div>

          {/* EXPORT CONTROLS */}

          <div className="report-export">
            <div className="report-format">
              <label>EXPORT FORMAT</label>

              <div className="report-format-options">
                {["TXT", "MD"].map((item) => (
                  <button
                    key={item}
                    className={format === item ? "active" : ""}
                    onClick={() => {
                      setFormat(item);
                      setGenerated(false);
                    }}
                  >
                    .{item}
                  </button>
                ))}
              </div>
            </div>

            <button
              className="report-download"
              onClick={downloadReport}
            >
              EXPORT REPORT <span>↓</span>
            </button>
          </div>

          {generated && (
            <div className="report-success">
              Report downloaded successfully.
            </div>
          )}

        </section>

      </div>

      <div className="reports-note">
        DEMONSTRATION REPORTS / SAMPLE PROTOTYPE DATA
      </div>

    </div>
  );
}
