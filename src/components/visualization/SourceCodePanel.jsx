import { useEffect, useRef, useState } from "react";
import Editor from "@monaco-editor/react";

import {
  FileCode,
  Code2,
  Activity
} from "lucide-react";

import "./SourceCodePanel.css";

function getLanguage(file = "") {
  const extension = file.split(".").pop();

  const languages = {
    py: "python",
    js: "javascript",
    jsx: "javascript",
    ts: "typescript",
    tsx: "typescript",
    java: "java",
    cpp: "cpp",
    c: "c",
    json: "json",
    html: "html",
    css: "css",
    sql: "sql",
    md: "markdown"
  };

  return languages[extension] || "plaintext";
}

export default function SourceCodePanel({
  node,
  executionFrame,
  sourceFiles = {}
}) {
  const editorRef = useRef(null);
  const decorationsRef = useRef(null);

  const [editorReady, setEditorReady] =
    useState(false);

  const source =
    sourceFiles[node?.file] ??
    node?.sourceCode ??
    node?.code;

  const hasSource = typeof source === "string";

  const code = hasSource
    ? source
    : "Source code is not available yet.\n" +
      "Waiting for repository backend integration.";

  const activeLine =
    executionFrame?.activeNodeId === node?.id
      ? executionFrame?.event?.line
      : null;

  function handleEditorMount(editor) {
    editorRef.current = editor;

    decorationsRef.current =
      editor.createDecorationsCollection();

    setEditorReady(true);
  }

  useEffect(() => {
    const editor = editorRef.current;
    const decorations = decorationsRef.current;

    if (!editor || !decorations || !node) return;

    decorations.clear();

    if (
      !hasSource ||
      !Number.isInteger(activeLine) ||
      activeLine < 1
    ) {
      return;
    }

    const model = editor.getModel();

    if (!model || activeLine > model.getLineCount()) {
      return;
    }

    decorations.set([
      {
        range: {
          startLineNumber: activeLine,
          startColumn: 1,
          endLineNumber: activeLine,
          endColumn: 1
        },

        options: {
          isWholeLine: true,
          className: "traceverse-active-line",
          glyphMarginClassName:
            "traceverse-execution-marker"
        }
      }
    ]);

    editor.revealLineInCenter(activeLine);

  }, [activeLine, node?.id, hasSource, editorReady, code]);

  if (!node) {
    return (
      <div className="source-code-panel">

        <div className="source-code-empty">

          <Code2 size={40} />

          <h3>Source Code Explorer</h3>

          <p>
            Select a building to inspect its
            corresponding source file.
          </p>

        </div>

      </div>
    );
  }

  return (
    <div className="source-code-panel">

      <div className="source-code-header">

        <div className="source-code-title">

          <FileCode size={18} />

          <strong>{node.label}</strong>

        </div>

        <span className="source-code-language">
          {getLanguage(node.file).toUpperCase()}
        </span>

      </div>

      <div className="source-code-path">
        {node.file}
      </div>

      {executionFrame && (
        <div className="source-execution-status">

          <Activity size={15} />

          {executionFrame.activeNodeId === node.id
            ? "Executing module"
            : "Execution replay active"}

        </div>
      )}

      <Editor
        height="420px"
        theme="vs-dark"
        path={node.file}
        language={getLanguage(node.file)}
        value={code}
        onMount={handleEditorMount}
        options={{
          readOnly: true,
          automaticLayout: true,
          fontSize: 13,

          minimap: {
            enabled: true
          },

          glyphMargin: true,
          lineNumbers: "on",
          scrollBeyondLastLine: false,
          wordWrap: "on",
          smoothScrolling: true,

          padding: {
            top: 12
          }
        }}
      />

      <div className="source-code-footer">

        <span>
          {node.loc || 0} lines of code
        </span>

        <span>
          {hasSource
            ? "READ ONLY"
            : "SOURCE UNAVAILABLE"}
        </span>

      </div>

    </div>
  );
}