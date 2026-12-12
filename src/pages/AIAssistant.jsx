import { useGraph } from "../context/useGraph";
import { askCodeAssistant } from "../utils/ragEngine";

import { useState, useEffect, useRef } from "react";
import "./AIAssistant.css";

export default function AIAssistant() {
  const [question, setQuestion] = useState("");

  const [messages, setMessages] = useState([
    {
      role: "bot",
      text: "Hello! I'm Traceverse AI. Ask me about functions, dependencies, code complexity or potential changes.",
    },
  ]);

  const { graphData, ensureSource, selectedNodeId, navigateToLocation } = useGraph();
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState(
    "local-ast",
  );
  const revision=useRef(0), bottom=useRef(null);
  useEffect(()=>{bottom.current?.scrollIntoView({block:"nearest"});},[messages,busy]);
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
    const request=++revision.current;
    setBusy(true);
    setQuestion("");
    setMessages((m) => [...m, { role: "user", text: query }]);
    try {
      const text = query.toLowerCase();
      const files = {...graphData.files};
      const words = new Set(text.match(/[a-z0-9_]+/g) || []);
      const matches = graphData.nodes.filter(n => n.file &&
        (n.id === selectedNodeId || text.includes(n.file.toLowerCase()) || words.has(n.label.toLowerCase())));
      const paths = [...new Set(matches.map(n => n.file))].filter(f => files[f] === undefined);
      await Promise.all(paths.slice(0, 8).map(async f => { files[f] = await ensureSource(f); }));
      const result = await askCodeAssistant({ query, graphData: {...graphData, files}, apiKey: null });
      if(request!==revision.current)return;
      setMode(result.mode);
      setMessages((m) => [
        ...m,
        { role: "bot", text: result.answer, citations: result.citations },
      ]);
    } catch {
      if(request===revision.current)setMessages(m=>[...m,{role:"bot",text:"Unable to retrieve source evidence. Try again."}]);
    } finally {
      if(request===revision.current)setBusy(false);
    }
  }

  return (
    <div className="ai-page">
      <div className="ai-heading">
        <div>
          <span className="ai-eyebrow">TRACEVERSE / INTELLIGENCE</span>
          <h1>AI Code Assistant</h1>
          <p>Explore source evidence locally. External AI is disabled until a secure backend is available.</p>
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

            <button onClick={()=>{revision.current++;setBusy(false);setMessages([]);}}>Clear conversation</button>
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
            <div ref={bottom}/>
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
