import { isCallable } from "../utils/symbols";
import { selectTour } from "../utils/selectTour";
import {useAutoTour, useGraphPlayback} from "./useGraphPlayback";
import StudioGraph from "./StudioGraph";
import ExplorerOverlay from "./ExplorerOverlay";
import { analyzeImpact } from "../utils/impactAnalyzer";
import { analyzeCodeIssues } from "../utils/detectiveAnalyzer";
import { useGraph } from "../context/useGraph";
import { useState, useEffect, useRef, useMemo } from "react";
import {
  Code2, Radar, Bug, MessageCircle,
  Network,
  Search,
  FileCode2,
  GitBranch,
  ChevronRight,
  CircleDot,
  ArrowRight,
  Activity,
  Scan,
  Braces,

  ArrowUpRight,
  Sparkles,
  Play,
  Pause,
} from "lucide-react";
import "./CodeExplorer.css";

export default function CodeExplorer({ openPanel, blocked }) {
  const {
    graphData: g, ensureSource,
    activeFile,
    activeLine = 1,
    selectedNodeId,
    navigateToLocation,
  } = useGraph();
  const file = activeFile && Object.hasOwn(g.files, activeFile) ? activeFile : Object.keys(g.files)[0],
    sourceCode = (g.files[file] || "").split(/\r?\n/);
  useEffect(() => { void ensureSource(file); }, [ensureSource, file]);
  const {nodes,edges,moduleEdges} = useMemo(()=>{
    // StudioGraph owns the expandable file groups. Never nest another
    // parser-generated file node inside them.
    const symbols = g.nodes.filter(n => n.kind !== "module");
    const groups = new Map(g.nodes.filter(n=>n.kind==="module").map(n=>[n.id,"module:"+n.file]));
    const calls = new Map(symbols.map(n=>[n.id,[]]));
    const edges = [], moduleEdges = [];
    for (const edge of g.edges) {
      if ([edge.type,edge.kind,edge.originalType].includes("contains")) continue;
      const {source,target,uncertain} = edge;
      moduleEdges.push({...edge,source:groups.get(source)??source,target:groups.get(target)??target});
      if (!calls.has(source) || !calls.has(target)) continue;
      edges.push(edge);
      if (!uncertain) calls.get(source).push(target);
    }
    const nodes = symbols.map(n=>({
      ...n, lines:n.start_line+"–"+n.end_line, desc:n.file,
      type:n.kind.toUpperCase(), calls:calls.get(n.id)
    }));
    return {nodes,edges,moduleEdges};
  },[g.nodes,g.edges]);
  const baseCurrent = nodes.find(
    (n) => n.id === selectedNodeId && n.file === file,
  ) ||
    nodes.filter(n=>n.file===file).sort((a,b)=>(a.end_line-a.start_line)-(b.end_line-b.start_line)).find(
      (n) =>
        n.file === file &&
        activeLine >= n.start_line &&
        activeLine <= n.end_line,
    ) || { calls: [], label: "No symbol", lines: "—", type: "—" };
  const [split, setSplit] = useState(false);
  const [mode, setMode] = useState(activeFile && baseCurrent.id ? "Source" : "");
  const [modules, setModules] = useState(!nodes.length);
  const [stage, setStage] = useState(0);
  const replay=useGraphPlayback(g,mode==="Replay",navigateToLocation,stage===2,blocked);
  const current = (mode === "Replay" && replay.step && nodes.find((n) => n.id === replay.step.node)) || baseCurrent;
  const selected = current.id;
  function playGraph(){setModules(false);if(mode==="Replay")replay.toggle();else{setSearch("");replay.start(selected);setMode("Replay")}}
  const impact = useMemo(()=>analyzeImpact(g,selected),[g,selected]);
  const scanning = stage > 0 || mode === "Detective";
  const findings = useMemo(
    () =>
      scanning
        ? Object.entries(g.files).flatMap(([f, s]) =>
            analyzeCodeIssues(f, s, g),
          )
        : [],
    [g, scanning],
  );
  const plan = useMemo(() => selectTour(g, findings), [g, findings]);
  const tour = useAutoTour(plan, replay, navigateToLocation, setMode, stage, setStage);
  const banner = useRef(null);
  const touring = stage > 0;
  useEffect(() => {
    if (touring) banner.current?.closest(".studio-stage")?.scrollIntoView({block:"center"});
  }, [touring]);
  const titles = ["Entry Point", "Critical Flow Playback", "Highest Impact Symbol", "Code Risk Check"];
  const summaries = [
    plan.entry?.label + " starts the trace in " + plan.entry?.file + ".",
    replay.explanation || "Following resolved calls.",
    plan.impact?.label + " connects " + impact.upstream.length + " upstream and " + impact.downstream.length + " downstream symbols.",
    plan.finding ? plan.finding.title + " · " + plan.finding.file + ":" + plan.finding.line :
      "0 static issues found" + (Object.values(g.files).some(s=>typeof s !== "string") ? " in loaded files" : "")
  ];
  const issuesFor = (n) =>
    findings.filter(
      (i) =>
        i.file === n.file && i.line >= n.start_line && i.line <= n.end_line,
    );
  function jump(f, l, id) {
    setModules(!nodes.length);
    navigateToLocation(f, l, id);
    setMode("Source");
  }
  const lineRef = useRef(null);
  useEffect(() => {
    lineRef.current?.scrollIntoView({ block: "nearest" });
  }, [file, activeLine, split]);
  const [search, setSearch] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [fileSearch, setFileSearch] = useState("");
  const matchingFiles = Object.keys(g.files).filter(f => f.toLowerCase().includes(fileSearch.trim().toLowerCase()));

  const visibleNodes = nodes.filter((n) =>
    (n.label + " " + n.file).toLowerCase().includes(search.trim().toLowerCase()),
  );

  const visibleFiles = new Set(visibleNodes.map(n=>n.file));
  const moduleFiles = Object.keys(g.files).filter(f =>
    !search || f.toLowerCase().includes(search.trim().toLowerCase()) || visibleFiles.has(f)
  );
  const selectNode = (node) => {
    navigateToLocation(node.file, node.start_line, node.id);
  };

  return (
    <div className="explorer-page">
      <div className="explorer-heading">
        <div>
          <div className="explorer-eyebrow">
            <span className="eyebrow-pulse" />
            TRACEVERSE / CODE INTELLIGENCE
          </div>
          <h1>
            Studio<span>.</span>
          </h1>
          <p>
            See the structure behind every function. Explore how your code
            thinks.
          </p>
        </div>

        <button
          className={`explorer-analyze ${showAll ? "analyze-active" : ""}`}
          onClick={() => setShowAll(!showAll)}
        >
          <Sparkles size={15} />
          {showAll ? "Hide insights" : "Analyze structure"}
          <ArrowUpRight size={14} />
        </button>
      </div>

      <div className="explorer-stats">
        <div className="explorer-stat">
          <div className="stat-icon violet">
            <Braces size={16} />
          </div>
          <div>
            <span>FUNCTIONS</span>
            <strong>{nodes.filter(isCallable).length}</strong>
          </div>
        </div>
        <div className="explorer-stat">
          <div className="stat-icon cyan">
            <Network size={16} />
          </div>
          <div>
            <span>CONNECTIONS</span>
            <strong>{edges.filter(e=>!e.uncertain).length}</strong>
          </div>
        </div>
        <div className="explorer-stat">
          <div className="stat-icon pink">
            <Activity size={16} />
          </div>
          <div>
            <span>ACTIVE SYMBOL</span>
            <strong>{current.label}</strong>
          </div>
        </div>
        <div className="explorer-stat status-stat">
          <div className="stat-icon green">
            <Scan size={16} />
          </div>
          <div>
            <span>WORKSPACE</span>
            <strong>{g.project.name}</strong>
          </div>
        </div>
      </div>

      <div className="explorer-toolbar">
        <div className="file-breadcrumb">
          <div className="file-icon">
            <FileCode2 size={15} />
          </div>
          <span>{g.project.name}</span>
          <ChevronRight size={13} />
          <select
            aria-label="Explorer file"
            value={file}
            onChange={(e) => { jump(e.target.value, 1); setSplit(true); }}
          >
            {Object.keys(g.files).map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </div>
        <div className="toolbar-right">
          <span className="python-label">{g.project.language}</span>
          <span className="parsed-label">
            <span /> PARSED GRAPH
          </span>
        </div>
      </div>

      <div className="explorer-file-browser">
        <label>Find source file <input aria-label="Find source file" placeholder="Filter by filename or path" value={fileSearch} onChange={e => setFileSearch(e.target.value)} /></label>
        <span>{matchingFiles.length} / {Object.keys(g.files).length} files</span>
        {fileSearch.trim() && <div className="explorer-file-results">{matchingFiles.length ? matchingFiles.map(f => <button key={f} onClick={() => { jump(f, 1); setSplit(true); setFileSearch(""); }}>{f}</button>) : <p>No matching files.</p>}</div>}
      </div>
      <div className="studio-tabs">
        {["Focus Graph", "Split View"].map((m, i) => (
          <button
            aria-pressed={split === Boolean(i)}
            key={m}
            onClick={() => setSplit(Boolean(i))}
          >
            {m}
          </button>
        ))}
        <span className="tab-divider" />
        {["Function Graph","Module Map"].map((label,i) => (
          <button key={label} disabled={!i && !nodes.length} aria-pressed={modules===Boolean(i)}
            onClick={()=>{setModules(Boolean(i));setMode("");setSearch("")}}>{label}</button>
        ))}
      </div>
      {!nodes.length && <p role="status">No symbols were detected. Showing the file map instead. Open Split View to inspect source.</p>}
      <div
        className="explorer-workspace"
        style={split ? undefined : { gridTemplateColumns: "1fr" }}
      >
        {split && (
          <section className="code-panel">
            {typeof g.files[file] !== "string" && <p>Source pending or unavailable.</p>}
            <div className="panel-title">
              <div>
                <Code2 size={16} />
                <strong>Source Code</strong>
                <span className="panel-subtitle">/ {file}</span>
              </div>
              <span className="editor-indicator">
                <span /> EDITOR
              </span>
            </div>

            <div className="editor-tabs">
              <div className="editor-tab active-tab">
                <span className="python-tab-dot">{file?.split(".").pop()}</span>
                {file}
                <CircleDot size={9} />
              </div>
              <div className="editor-tab muted-tab">+</div>
            </div>

            <div className="code-content">
              <div className="code-minimap">
                {sourceCode.map((line, i) => (
                  <div
                    key={i}
                    className={`minimap-line ${activeLine === i + 1 ? "minimap-active" : ""}`}
                    style={{
                      width: `${Math.max(12, Math.min(90, line.length * 2.5))}%`,
                    }}
                  />
                ))}
              </div>

              <div className="code-lines">
                {sourceCode.map((line, i) => {
                  const lineNumber = i + 1;
                  const selectedLines = current.lines.split("–").map(Number);
                  const highlighted =
                    lineNumber >= selectedLines[0] &&
                    lineNumber <= selectedLines[1];

                  return (
                    <div
                      key={i}
                      className={`code-line ${highlighted ? "selected-code-line" : ""} ${activeLine === lineNumber ? "active-code-line" : ""}`}
                      ref={activeLine === lineNumber ? lineRef : null}
                      onClick={() => jump(file, lineNumber)}
                    >
                      <span className="line-number">
                        {String(lineNumber).padStart(2, "0")}
                      </span>
                      <code>{line || " "}</code>
                      {activeLine === lineNumber && (
                        <span className="line-marker" />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="code-footer">
              <span>
                <CircleDot size={10} /> {g.project.language}
              </span>
              <span>
                {sourceCode.length} lines <i /> UTF-8 <i /> LF
              </span>
            </div>
          </section>
        )}
        <section className="graph-panel">
          <div className="panel-title graph-title">
            <div>
              <Network size={16} />
              <strong>Dependency Graph</strong>
              <span className="live-tag">LIVE VIEW</span>
            </div>
            <span className="graph-count">
              {selected ? 1 : 0} / {nodes.length} SELECTED
            </span>
          </div>

          <div className="graph-toolbar">
            <div className="graph-search">
              <Search size={14} />
              <input
                placeholder="Search symbols or paths..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <span>/</span>
            </div>
            <button
              className="replay-launch"
              aria-label={replay.playing ? "Pause" : "Play Graph"}
              title={replay.playing ? "Pause" : "Play Graph"}
              disabled={!replay.entries.length}
              onClick={playGraph}
            >
              {replay.playing ? (
                <Pause size={14} fill="currentColor" />
              ) : (
                <Play size={14} fill="currentColor" />
              )}
            </button>
            <button className="tour-launch" aria-label="Auto-Tour" disabled={!plan.entry || !!stage}
              onClick={()=>{
                setModules(false);
                setSearch("");
                tour.advance();
              }}><Sparkles size={14}/> Auto-Tour</button>
          </div>

          <StudioGraph
            blast={mode==="Blast Radius"} modules={modules} files={moduleFiles}
            nodes={mode==="Replay"?nodes:visibleNodes}
            traversedEdges={mode==="Replay"?replay.edges:undefined}
            edges={modules?moduleEdges:edges}
            selected={selected}
            onSelect={(n) => {
              if(mode==="Replay"){replay.start(n.id);return}selectNode(n);
              setMode(mode || "Source");
            }}
            decorations={Object.fromEntries(
              nodes.map((n) => [
                n.id,
                {
                  dim: mode==="Replay"?!replay.visited.has(n.id):
                    mode === "Blast Radius" &&
                    n.id !== selected &&
                    !impact.affected.includes(n.id),
                  pulse: mode==="Replay"?replay.visited.has(n.id):
                    mode === "Blast Radius" &&
                    (n.id === selected || impact.affected.includes(n.id)),
                  badge: mode==="Replay"&&replay.step?.node===n.id?replay.step.event:mode==="Detective"?issuesFor(n)[0]?.type:undefined,
                },
              ]),
            )}
          >
            {!!stage && <section className="tour-banner" ref={banner}>
              <div aria-live="polite"><strong>Stage {stage}/4 · {titles[stage-1]}</strong>
                <span>{summaries[stage-1]}</span></div>
              <button onClick={tour.advance}>{stage===4?"Finish":"Next"}</button>
              <button onClick={tour.stop}>Stop Tour</button>
              <progress value={stage} max="4" />
            </section>}
            <nav className="studio-dock">
              {[["Source",Code2],["Blast Radius",Radar],["Detective",Bug],["Ask AI",MessageCircle],["Replay",Activity]].map(([m,Icon]) => (
                <button
                  key={m} aria-label={m} title={m}
                  disabled={m==="Replay" && !replay.entries.length}
                  aria-pressed={m === mode}
                  onClick={() => {
                    if(m==="Replay"){playGraph();return}
                    if (!nodes.length) {
                      if (m==="Source") setSplit(true);
                      else openPanel({"Ask AI":"AI Assistant","Detective":"Code Detective","Blast Radius":"Impact Analysis"}[m]);
                      return;
                    }
                    setModules(false);
                    if (!selected) selectNode(nodes.find(n=>n.file===file) || nodes[0]);
                    setMode(m);
                  }}
                >
                  <Icon size={15}/><span>{m}</span>
                </button>
              ))}
            </nav>
            <ExplorerOverlay replay={replay} openPanel={openPanel}
              mode={mode}
              node={current}
              g={g}
              impact={impact}
              issues={issuesFor(current)}
              switchMode={setMode}
              startReplay={(id) => {
                setModules(false);
                setSearch("");
                replay.start(id);
                setMode("Replay");
              }}
              split={async () => {
                if (document.fullscreenElement) await document.exitFullscreen();
                setSplit(true);
                if(mode==="Replay")replay.move(replay.index);else setMode("");
              }}
              jump={jump}
              line={activeLine}
            />
          </StudioGraph>
          <div className="node-details">
            <div className="details-heading">
              <div>
                <span className="details-icon">
                  <GitBranch size={13} />
                </span>{" "}
                FUNCTION INTELLIGENCE
              </div>
              <span className="symbol-tag">SYMBOL · {current.type}</span>
            </div>

            <div className="function-name-row">
              <div>
                <h3>{current.label}</h3>
                <p>{current.desc}</p>
              </div>
              <span className="function-number">
                #{String(nodes.indexOf(current) + 1).padStart(2, "0")}
              </span>
            </div>

            <div className="detail-meta">
              <div>
                <span>SOURCE RANGE</span>
                <strong>{current.lines}</strong>
              </div>
              <div>
                <span>OUTGOING CALLS</span>
                <strong>{String(current.calls.length).padStart(2, "0")}</strong>
              </div>
              <div>
                <span>NODE TYPE</span>
                <strong>{current.type}</strong>
              </div>
            </div>

            <div className="calls-list">
              <span>CONNECTED FUNCTIONS</span>
              <div className="calls-items">
                {[
                  ...current.calls,
                  ...nodes
                    .filter((node) => node.calls.includes(current.id))
                    .map((node) => node.id),
                ].filter((id, index, arr) => arr.indexOf(id) === index)
                  .length ? (
                  [
                    ...current.calls,
                    ...nodes
                      .filter((node) => node.calls.includes(current.id))
                      .map((node) => node.id),
                  ]
                    .filter((id, index, arr) => arr.indexOf(id) === index)
                    .map((id) => {
                      const target = nodes.find((node) => node.id === id);

                      return (
                        <button
                          key={id}
                          className="connection-button"
                          onClick={() => jump(target.file,target.start_line,target.id)}
                        >
                          <ArrowRight size={11} />
                          {target.label}
                        </button>
                      );
                    })
                ) : (
                  <p>No connected functions detected.</p>
                )}
              </div>
            </div>

            {showAll && (
              <div className="insight-note">
                <Sparkles size={14} />
                <div>
                  <strong>Structure insight</strong>
                  <p>
                    This function has {current.calls.length} outgoing connection
                    {current.calls.length === 1 ? "" : "s"}. Select another node
                    to inspect its relationships.
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      <div className="explorer-bottom">
        <div>
          <span className="bottom-dot" /> {g.project.name}{" "}
          <span className="bottom-divider">/</span> {nodes.length} symbols
          mapped
        </div>
        <span>
          TRACEVERSE <i>✳</i> CODE INTELLIGENCE ENGINE
        </span>
      </div>
    </div>
  );
}
