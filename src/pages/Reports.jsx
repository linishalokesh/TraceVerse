import { useState } from "react";
import {
  FileText, Download, FileCode2, Network,
  Activity, ShieldCheck, CalendarDays, CheckCircle2
} from "lucide-react";
import "./Reports.css";

const reportTypes = [
  {
    title: "Code Analysis Report",
    description: "Functions, dependencies, complexity and code structure.",
    icon: FileCode2,
    details: ["Code structure", "Function breakdown", "Complexity overview"]
  },
  {
    title: "Architecture Report",
    description: "Module relationships and application architecture.",
    icon: Network,
    details: ["Module overview", "Dependency connections", "Architecture diagram"]
  },
  {
    title: "Execution Report",
    description: "Execution flow, replay activity and runtime insights.",
    icon: Activity,
    details: ["Execution steps", "Runtime metrics", "Output summary"]
  },
  {
    title: "Security & Impact Report",
    description: "Detected issues, warnings and potential code impact.",
    icon: ShieldCheck,
    details: ["Detected issues", "Impact analysis", "Suggested improvements"]
  }
];

export default function Reports() {
  const [selected, setSelected] = useState(0);
  const [format, setFormat] = useState("TXT");
  const [generated, setGenerated] = useState(false);

  const downloadReport = () => {
    const report = reportTypes[selected];

    const content = `
TRACEVERSE — ${report.title.toUpperCase()}
==========================================

Generated: ${new Date().toLocaleString()}

PROJECT OVERVIEW
Project: Sample Application
Platform: Traceverse Code Intelligence
Analysis Status: Prototype Preview

REPORT DETAILS
${report.details.map((item, i) => `${i + 1}. ${item}`).join("\n")}

SUMMARY
This report is generated using Traceverse prototype sample data.
It demonstrates how code analysis insights can be organized
into an exportable project report.

NOTE
This is a demonstration report. It does not represent
a real analysis of uploaded source code.
`;

    const blob = new Blob([content], {
      type: format === "TXT" ? "text/plain" : "text/markdown"
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `traceverse-${report.title.toLowerCase().replaceAll(" ", "-")}.${format.toLowerCase()}`;
    link.click();
    URL.revokeObjectURL(url);

    setGenerated(true);
  };

  return (
    <div className="reports-page">
      <div className="reports-header">
        <div>
          <div className="reports-eyebrow">
            <FileText size={14} /> DOCUMENTATION CENTER
          </div>
          <h1>Exportable Reports</h1>
          <p>Generate and export structured insights from your codebase.</p>
        </div>

        <div className="reports-header-icon">
          <FileText size={27} />
        </div>
      </div>

      <div className="reports-summary">
        <div>
          <span>Available report templates</span>
          <strong>04</strong>
        </div>
        <div>
          <span>Export formats</span>
          <strong>02</strong>
        </div>
        <div>
          <span>Report status</span>
          <strong className="reports-ready">Ready to generate</strong>
        </div>
      </div>

      <div className="reports-layout">
        <section className="reports-templates">
          <div className="reports-section-heading">
            <div>
              <h2>Choose a report</h2>
              <p>Select the insights you want to export.</p>
            </div>
          </div>

          <div className="report-template-list">
            {reportTypes.map((report, index) => {
              const Icon = report.icon;

              return (
                <button
                  key={report.title}
                  className={`report-template ${selected === index ? "active" : ""}`}
                  onClick={() => {
                    setSelected(index);
                    setGenerated(false);
                  }}
                >
                  <div className="report-template-icon">
                    <Icon size={20} />
                  </div>

                  <div className="report-template-content">
                    <strong>{report.title}</strong>
                    <span>{report.description}</span>
                  </div>

                  <div className="report-radio">
                    {selected === index && <span />}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section className="report-preview">
          <div className="report-preview-heading">
            <div>
              <span>DOCUMENT PREVIEW</span>
              <h2>{reportTypes[selected].title}</h2>
            </div>
            <FileText size={23} />
          </div>

          <div className="report-document">
            <div className="document-brand">
              <span className="document-logo">T.</span>
              <span>TRACEVERSE</span>
            </div>

            <div className="document-rule" />

            <div className="document-tag">PROJECT ANALYTICS</div>
            <h2>{reportTypes[selected].title}</h2>
            <p className="document-description">
              {reportTypes[selected].description}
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

            <h3>Report Contents</h3>

            {reportTypes[selected].details.map((item, index) => (
              <div className="document-detail" key={item}>
                <span>0{index + 1}</span>
                {item}
                <CheckCircle2 size={14} />
              </div>
            ))}

            <div className="document-footer">
              TRACEVERSE · CODE INTELLIGENCE PLATFORM
            </div>
          </div>

          <div className="report-export">
            <div>
              <label>Export format</label>
              <div className="report-format-options">
                {["TXT", "MD"].map((item) => (
                  <button
                    key={item}
                    className={format === item ? "active" : ""}
                    onClick={() => setFormat(item)}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            <button className="report-download" onClick={downloadReport}>
              <Download size={16} />
              Export Report
            </button>
          </div>

          {generated && (
            <div className="report-success">
              <CheckCircle2 size={16} />
              Your report has been downloaded successfully.
            </div>
          )}
        </section>
      </div>

      <div className="reports-note">
        <CalendarDays size={15} />
        Reports currently use demonstration data from the prototype.
      </div>
    </div>
  );
}