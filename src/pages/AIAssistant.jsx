
import { useState } from "react";
import "./AIAssistant.css";

export default function AIAssistant() {
  const [question, setQuestion] = useState("");

  const [messages, setMessages] = useState([
    {
      role: "bot",
      text: "Hello! I'm Traceverse AI. Ask me about functions, dependencies, code complexity or potential changes."
    }
  ]);

  const ask = () => {
    if (!question.trim()) return;

    const q = question.trim();

    setMessages((prev) => [
      ...prev,
      { role: "user", text: q },
      {
        role: "bot",
        text: "Based on the sample codebase, this operation is connected to the main application flow. Check the dependency graph and impact analysis to understand its relationships. This is a prototype response."
      }
    ]);

    setQuestion("");
  };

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
          PROTOTYPE MODE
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
              <div
                className={`ai-message ${message.role}`}
                key={index}
              >
                <div className="ai-message-meta">
                  {message.role === "bot" ? "TRACEVERSE AI" : "YOU"}
                  <span>{String(index + 1).padStart(2, "0")}</span>
                </div>

                <div className="ai-bubble">
                  {message.text}
                </div>
              </div>
            ))}
          </div>

          <div className="ai-suggestions">
            <span className="ai-suggestions-label">TRY ASKING</span>

            <div className="ai-suggestion-list">
              {[
                "Explain the architecture",
                "Which functions are connected?",
                "Find complex functions"
              ].map((suggestion) => (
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
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && ask()}
              placeholder="Ask something about your codebase..."
            />

            <button onClick={ask} disabled={!question.trim()}>
              SEND <span>↗</span>
            </button>
          </div>

          <div className="ai-input-note">
            Responses are generated from sample prototype data.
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
            <strong>Sample repository</strong>
            <p>
              The assistant currently uses predefined prototype
              responses. Live AI integration is not connected.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
