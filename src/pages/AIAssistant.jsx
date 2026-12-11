import { useGraph } from "../context/GraphContext";
import { askCodeAssistant } from "../utils/ragEngine";

import { useState } from "react";
import "./AIAssistant.css";

export default function AIAssistant() {
  const [question, setQuestion] = useState("");

  const [messages, setMessages] = useState([
    {
      role: "bot",
      text: "Hello! I'm Traceverse AI. Ask me about functions, dependencies, code complexity or potential changes.",
    },
  ]);

  const { graphData, selectedNodeId, navigateToLocation } = useGraph();
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState(
    import.meta.env.VITE_GEMINI_API_KEY ? "gemini" : "local-ast",
  );
  const symbols = [
    ...new Set(
      [graphData.nodes.find((n) => n.id === selectedNodeId), ...graphData.nodes]
        .filter(Boolean)
        .map((n) => n.label),
    ),
  ].slice(0, 3);
  async function ask() {
    const query = question.trim();
    if (!query || busy) return;
    setBusy(true);
    setQuestion("");
    setMessages((m) => [...m, { role: "user", text: query }]);
    try {
      const result = await askCodeAssistant({ query, graphData });
      setMode(result.mode);
      setMessages((m) => [
        ...m,
        { role: "bot", text: result.answer, citations: result.citations },
      ]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ai-page">
      <div className="ai-heading">
        <div>
          <span className="ai-eyebrow">TRACEVERSE / INTELLIGENCE</span>
          <h1>AI Code Assistant</h1>
          <p>Understand your codebase through natural language.</p>
        </div>

        <div className="ai-status">
          <span className="ai-status-dot"></span>
          {mode === "gemini" ? "GEMINI RAG" : "LOCAL AST MODE"}
        </div>
      </div>

      <div className="ai-workspace">
        <div className="ai-chat">
          <div className="ai-chat-top">
            <div>
              <span className="ai-chat-label">ASSISTANT</span>
              <strong>Traceverse Intelligence</strong>
              <small>Codebase conversation</small>
            </div>

            <span className="ai-session">SESSION 01</span>
          </div>

          <div className="ai-messages">
            {messages.map((message, index) => (
              <div className={`ai-message ${message.role}`} key={index}>
                <div className="ai-message-meta">
                  {message.role === "bot" ? "TRACEVERSE AI" : "YOU"}
                  <span>{String(index + 1).padStart(2, "0")}</span>
                </div>

                <div className="ai-bubble">
                  {message.text}
                  <div className="ai-suggestion-list">
                    {message.citations?.map((c) => (
                      <button
                        key={c.nodeId}
                        onClick={() =>
                          navigateToLocation(c.file, c.line, c.nodeId)
                        }
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="ai-suggestions">
            <span className="ai-suggestions-label">TRY ASKING</span>

            <div className="ai-suggestion-list">
              {symbols
                .map((label) => "Explain " + label)
                .map((suggestion) => (
                  <button
                    key={suggestion}
                    onClick={() => setQuestion(suggestion)}
                  >
                    {suggestion}
                  </button>
                ))}
            </div>
          </div>

          <div className="ai-input">
            <input
              aria-label="Question"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && ask()}
              placeholder="Ask something about your codebase..."
            />

            <button onClick={ask} disabled={busy || !question.trim()}>
              SEND <span>↗</span>
            </button>
          </div>

          <div className="ai-input-note">
            {busy
              ? "Retrieving source evidence…"
              : "Click a citation to inspect its source."}
          </div>
        </div>

        <aside className="ai-sidebar">
          <div className="ai-side-section">
            <span className="ai-side-label">CAPABILITIES</span>

            <div className="ai-capability">
              <strong>01</strong>
              <div>
                <b>Architecture</b>
                <span>Understand project structure</span>
              </div>
            </div>

            <div className="ai-capability">
              <strong>02</strong>
              <div>
                <b>Dependencies</b>
                <span>Explore function relationships</span>
              </div>
            </div>

            <div className="ai-capability">
              <strong>03</strong>
              <div>
                <b>Code complexity</b>
                <span>Identify complex operations</span>
              </div>
            </div>

            <div className="ai-capability">
              <strong>04</strong>
              <div>
                <b>Change impact</b>
                <span>Explore potential side effects</span>
              </div>
            </div>
          </div>

          <div className="ai-side-note">
            <span className="ai-side-label">CURRENT ENVIRONMENT</span>
            <strong>{graphData.project.name}</strong>
            <p>
              {graphData.nodes.length} symbols · {graphData.edges.length} edges
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
