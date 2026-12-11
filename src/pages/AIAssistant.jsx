
import { useState } from "react";
import { BrainCircuit, Send, Sparkles, User, Bot } from "lucide-react";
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

    const q = question;
    setMessages(prev => [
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
          <span className="ai-eyebrow">TRACEVERSE INTELLIGENCE</span>
          <h1>AI Code Assistant</h1>
          <p>Understand your codebase through natural language.</p>
        </div>
        <div className="ai-status"><Sparkles size={15}/> AI ONLINE</div>
      </div>

      <div className="ai-chat">
        <div className="ai-chat-top">
          <BrainCircuit size={21}/>
          <div><strong>Traceverse Assistant</strong><small>Code intelligence · Prototype mode</small></div>
        </div>

        <div className="ai-messages">
          {messages.map((m, i) => (
            <div className={`ai-message ${m.role}`} key={i}>
              <div className="ai-avatar">
                {m.role === "bot" ? <Bot size={17}/> : <User size={17}/>}
              </div>
              <div className="ai-bubble">{m.text}</div>
            </div>
          ))}
        </div>

        <div className="ai-suggestions">
          {["Explain the architecture", "Which functions are connected?", "Find complex functions"].map(s => (
            <button key={s} onClick={() => setQuestion(s)}>{s}</button>
          ))}
        </div>

        <div className="ai-input">
          <input
            value={question}
            onChange={e => setQuestion(e.target.value)}
            onKeyDown={e => e.key === "Enter" && ask()}
            placeholder="Ask anything about your codebase..."
          />
          <button onClick={ask}><Send size={18}/></button>
        </div>
      </div>
    </div>
  );
}
