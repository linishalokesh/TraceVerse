import { useState } from "react";
import { askCodeAssistant } from "../utils/ragEngine";
export default function GraphIntel({ graph, node, jump }) {
  const [result, setResult] = useState(null),
    [busy, setBusy] = useState(false),
    [question, setQuestion] = useState("");
  async function ask(prompt) {
    setBusy(true);
    try {
      setResult(
        await askCodeAssistant({
          query: prompt + " " + node.label + " " + node.file,
          graphData: graph,
        }),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <h3>Ask about {node.label}</h3>
      {[
        "Explain selected node",
        "What breaks if I edit this?",
        "Find risks",
      ].map((s) => (
        <button key={s} disabled={busy} onClick={() => ask(s)}>
          {s}
        </button>
      ))}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(question);
        }}
      >
        <input
          aria-label="Graph question"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
        />
        <button disabled={busy || !question.trim()}>Ask</button>
      </form>
      {busy && <p>Retrieving evidence…</p>}
      {result && (
        <>
          <p>{result.answer}</p>
          {result.citations.map((c) => (
            <button
              key={c.nodeId}
              onClick={() => jump(c.file, c.line, c.nodeId)}
            >
              {c.label}
            </button>
          ))}
        </>
      )}
    </>
  );
}
