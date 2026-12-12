import RepositoryPanel from "./pages/RepositoryPanel";
import { isCallable } from "./utils/symbols";
import "./studio.css";
import { adapters } from "./utils/codeParser";
import { GraphProvider } from "./context/GraphContext";

import { useGraph } from "./context/useGraph";
import { lazy, Suspense, useCallback, Fragment, useRef, useState, useEffect } from "react";
import {
  Activity,
  ArrowUpRight,
  BrainCircuit,
  Boxes,
  ChevronRight,
  Code2,
  FileCode2,
  FileText,
  GitFork,
  LayoutDashboard,
  Network,
  Play,
  Search,
  Settings,

  UploadCloud,

  CheckCircle2,
  Plus,
} from "lucide-react";

import "./App.css";
import CodeExplorer from "./pages/CodeExplorer";
import LiveReplay from "./pages/LiveReplay";
import ImpactAnalysis from "./pages/ImpactAnalysis";
import AIAssistant from "./pages/AIAssistant";
import WorkspaceDialog from "./pages/WorkspaceDialog";
const CodeCity = lazy(() => import("./components/visualization/CodeCity"));
import CodeDetective from "./pages/CodeDetective";
import Reports from "./pages/Reports";
import CodeDNA from "./pages/CodeDNA";

// Directory drops expose entries in batches, unlike the folder picker.
async function droppedSources(transfer) {
  const roots = Array.from(transfer.items, item=>item.webkitGetAsEntry?.()).filter(Boolean);
  if (!roots.some(entry=>entry.isDirectory)) return Array.from(transfer.files);
  const files = [];
  async function collect(entry) {
    if (entry.isFile) {
      const file = await new Promise((resolve,reject)=>entry.file(resolve,reject));
      Object.defineProperty(file,"webkitRelativePath",{value:entry.fullPath.slice(1)});
      files.push(file);
    } else if (entry.isDirectory && ![".git","node_modules",".venv","__pycache__"].includes(entry.name)) {
      const reader = entry.createReader();
      while (true) {
        const batch = await new Promise((resolve,reject)=>reader.readEntries(resolve,reject));
        if (!batch.length) break;
        for (const child of batch) await collect(child);
      }
    }
  }
  for (const root of roots) await collect(root);
  return files;
}

function App() {
  const [active, setActive] = useState("Overview");
  const [{panel, revision}, setDialog] = useState({panel:"", revision:0});
  const navigate = useCallback(name => {
    setActive(name);
    setDialog(prev => prev.panel ? {panel:"", revision:prev.revision+1} : prev);
  }, []);
  return (
    <GraphProvider onNavigate={navigate}>
      <Workspace panel={panel} openPanel={panel=>setDialog({panel,revision})} revision={revision} active={active} setActive={setActive} />
    </GraphProvider>
  );
}
function Workspace({ panel, openPanel, revision, active, setActive }) {
  const {
    graphData: g, checkBackendHealth, loading,
    ingestFile,
    parseStatus,
    ingestGitHubRepo,
    loadSampleProject,
    availableProjects,
    navigateToLocation,
  } = useGraph();
  useEffect(() => { window.scrollTo(0, 0); }, [active]);
  const [connected, setConnected] = useState(false);
  useEffect(() => {

    let live = true;
    function probe() {
      checkBackendHealth().then(data => {if (live) setConnected(data.status === "ok");})
        .catch(() => {if (live) setConnected(false);});
    }
    probe();
    const timer = setInterval(probe, 30000);
    return () => {live = false; clearInterval(timer);};
  }, [panel, checkBackendHealth, loading]);
  // Reset page-local playback, filters and selections on graph replacement.
  const [workspace, setWorkspace] = useState({ graph: g, revision: 0 });
  if (workspace.graph.nodes !== g.nodes) {
    setWorkspace({ graph: g, revision: workspace.revision + 1 });
  }
  const [repo, setRepo] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const fileRef = useRef(null);

  const navigation = [
    {
      title: "Workspace",
      items: [
        { name: "Overview", icon: LayoutDashboard },
        { name: "Studio", icon: Code2 },
        { name: "3D Code City", icon: Boxes },
        { name: "Live Replay", icon: Play },
      ],
    },
  ];

  const [url, setUrl] = useState(""),
    folderRef = useRef(null),
    searchRef = useRef(null);
  useEffect(() => {
    function focus(e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    }
    window.addEventListener("keydown", focus);
    return () => window.removeEventListener("keydown", focus);
  }, []);
  const results = search.trim()
    ? [
        ...g.nodes,
        ...Object.keys(g.files).map((file) => ({
          label: file,
          file,
          start_line: 1,
        })),
      ]
        .filter((n) =>
          (n.label + " " + n.file)
            .toLowerCase()
            .includes(search.trim().toLowerCase()),
        )
        .slice(0, 8)
    : [];
  const [searchJump, setSearchJump] = useState(0);
  function go(n) {
    setSearchJump(value => value + 1);
    setSearch("");
    navigateToLocation(n.file, n.start_line, n.id);
  }

  const chooseFile = async (file) => {
    if (!file) return;
    if (!(await ingestFile(file))) return;
    setRepo({
      name: file.name || file[0]?.webkitRelativePath?.split("/")[0] || "Folder",
    });
    setNotice(`Source loaded`);
  };

  const handleNavigation = (name) => {
    setActive(name);
    setNotice("");
  };

  const renderPage = () => {
    if (active === "Studio") return <CodeExplorer key={revision+"-"+searchJump} openPanel={openPanel} blocked={Boolean(panel)} />;
    if (active === "Live Replay") return <LiveReplay />;
    if (active === "3D Code City") return (
      <section className="studio-page">
        <header><small>{g.project.name}</small><h1>3D Code City</h1></header>
        <Suspense fallback={<p>Loading city…</p>}><CodeCity /></Suspense>
      </section>
    );

    const quickLinks = [
      {
        name: "3D Code City",
        desc: "Visualize system connections",
        icon: Network,
      },
      { name: "Live Replay", desc: "Explore execution paths", icon: Play },
      {
        name: "Impact Analysis", panel:true,
        desc: "Discover affected components",
        icon: GitFork,
      },
      {
        name: "AI Assistant", panel:true,
        desc: "Ask questions about code",
        icon: BrainCircuit,
      },
    ];

    return (
      <div className="dashboard-content overview-page">
        <header className="ingest-heading">
          <div><span className="section-label">WORKSPACE / IMPORT</span><h1>Analyze a repository</h1></div>
          <span className="backend-badge" data-online={connected}>{connected ? "FastAPI :8000 Connected" : "Browser AST Mode"}</span>
        </header>
        <RepositoryPanel connected={connected} refresh={loading} onOpen={()=>{setRepo(null);setActive("Studio");}}
          github={<form
                  onSubmit={(e) => {
                    e.preventDefault();
                    ingestGitHubRepo(url).then((ok) => {
                      if (ok) setRepo({ name: url });
                    });
                  }}
                >
                  <input
                    aria-label="GitHub repository"
                    placeholder="GitHub repository URL"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                  />
                  <button disabled={loading || !url.trim()}>Analyze GitHub Repo</button>
                </form>}>
            {/* UPLOAD */}
            <div
              className={`upload-panel ${dragging ? "dragging" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                droppedSources(e.dataTransfer).then(files=>{
                  if (!files.length) return setNotice("No readable files in this drop.");
                  return chooseFile(files.length===1?files[0]:files);
                }).catch(error=>setNotice(error.message));
              }}
            >
              <input
                ref={fileRef}
                type="file"
                multiple accept=".zip,.py,.js,.jsx,.ts,.tsx,.java,.cbl,.cob,.sql,.f90"
                hidden
                onChange={(e) => chooseFile(e.target.files.length===1?e.target.files[0]:e.target.files)}
              />

              <div className="upload-symbol">
                <UploadCloud size={23} />
              </div>

              <div className="upload-copy">
                <strong>
                  {repo ? repo.name : "Drop a ZIP, folder or source files"}
                </strong>
                <p>{parseStatus}</p>
              </div>

              <button
                className="upload-button"
                onClick={() => fileRef.current?.click()}
              >
                {repo ? "Change file" : "Select files"} <Plus size={15} />
              </button>
              <div className="repo-tools">
                <input
                  type="file"
                  ref={folderRef}
                  webkitdirectory=""
                  multiple
                  hidden
                  onChange={(e) => chooseFile(e.target.files)}
                />
                <button onClick={() => folderRef.current.click()}>
                  Select Folder
                </button>
                
              </div>
            </div>
          <div className="fixture-pills"><span>Try fixture:</span>
            {availableProjects.map(({project:{name,language}})=>(
              <button key={name} aria-label={"Open "+name} onClick={()=>{
                loadSampleProject(name); setRepo(null); handleNavigation("Studio");
              }}>{name} · {language.includes("TypeScript")?"TS":language}</button>
            ))}
          </div>
        </RepositoryPanel>
        {/* METRICS */}
        <section className="overview-metrics">
          <div className="section-label">
            Project at a glance
          </div>

          <div className="metrics-grid">
            <div className="metric">
              <span>Files</span>
              <strong>{Object.keys(g.files).length}</strong>
              <small>{g.project.name}</small>
            </div>
            <div className="metric">
              <span>Functions</span>
              <strong>
                {
                  g.nodes.filter(isCallable).length
                }
              </strong>
              <small>Parsed symbols</small>
            </div>
            <div className="metric">
              <span>Connections</span>
              <strong>{g.edges.length}</strong>
              <small>Recorded edges</small>
            </div>
            <div className="metric">
              <span>Environment</span>
              <strong className="metric-status">{connected ? "Connected" : "Local"}</strong>
              <small>{g.project.language}</small>
            </div>
          </div>
        </section>

        {/* MAIN WORKSPACE */}
        <section className="overview-workspace">
          <div className="workspace-main">
          <div className="hero-visual overview-editor">
            <div className="visual-header"><span>Source preview</span><span>{g.project.language}</span></div>
            {Object.entries(g.files).filter(([,source])=>typeof source==="string").slice(0, 1).map(([file, source]) => (
              <div className="overview-code-window" key={file}>
                <button className="overview-code-tab" onClick={() => navigateToLocation(file, 1)}><FileCode2 size={14}/><span>{file}</span><ArrowUpRight size={14}/></button>
                <pre>{String(source).split("\n").slice(0, 8).map((line, i) => <span className="overview-code-line" key={i}><i>{String(i + 1).padStart(2, "0")}</i><code>{line || " "}</code></span>)}</pre>
                <div className="overview-code-footer"><span>Active repository</span><span>UTF-8</span></div>
              </div>
            ))}
          </div>

          </div>
          {/* SIDE PANEL */}
          <aside className="workspace-side">
            
            <h2>Explore tools</h2>

            <div className="quick-links">
              {quickLinks.map((item) => {
                const Icon = item.icon;

                return (
                  <button
                    className="quick-link"
                    key={item.name}
                    onClick={() => item.panel ? openPanel(item.name) : handleNavigation(item.name)}
                  >
                    <Icon size={18} />
                    <span className="quick-info">
                      <strong>{item.name}</strong>
                      <small>{item.desc}</small>
                    </span>
                    <ArrowUpRight size={15} />
                  </button>
                );
              })}
            </div>

            
          </aside>
        </section>
        <CodeDNA />
      </div>
    );
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">
            <Activity size={23} />
          </div>
          <div>
            <h2>
              Trace<span>Verse</span>
            </h2>
            <p>Code intelligence</p>
          </div>
        </div>

        <div className="workspace-select">
          <div className="workspace-avatar">N</div>
          <div className="workspace-info">
            <strong>Nexora</strong>
            <span>Team workspace</span>
          </div>

        </div>

        <div className="nav-container">
          {navigation.map((group, groupIndex) => (
            <div className="nav-group" key={group.title}>
              <p className="nav-heading"><span className="nav-section-index" aria-hidden="true">{String(groupIndex + 1).padStart(2, "0")}</span>{group.title}</p>

              {group.items.map(({ name, icon: Icon }, itemIndex) => (
                <button
                  key={name}
                  className={`nav-item ${active === name ? "active" : ""}`}
                  aria-label={name}
                  aria-current={active === name ? "page" : undefined}
                  title={name}
                  onClick={() => handleNavigation(name)}
                >
                  <Icon size={16} />
                  <span>{name}</span>
                  <span className="nav-item-index" aria-hidden="true">{String(itemIndex + 1).padStart(2, "0")}</span>

                </button>
              ))}
            </div>
          ))}
        </div>

        <div className="sidebar-bottom">
          <div className="user-profile">
            <div className="user-avatar">NX</div>
            <div className="user-info">
              <strong>NEXORA · TraceVerse</strong>
            </div>

          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Workspace</span>
            <ChevronRight size={15} />
            <strong>{active}</strong>
          </div>

          <div className="top-actions">
            <div className="search-box">
              <Search size={16} />
              <input
                ref={searchRef}
                placeholder="Search symbols or files"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && results[0]) go(results[0]);
                  if (e.key === "Escape") setSearch("");
                }}
              />
              {search && (
                <div className="studio-results">
                  {results.length
                    ? results.map((n) => (
                        <button key={n.id || n.file} onClick={() => go(n)}>
                          {n.label} · {n.file}
                        </button>
                      ))
                    : "No matches"}
                </div>
              )}
              <kbd>⌘ K</kbd>
            </div>
            <button className="top-tool" aria-label="Export" onClick={()=>openPanel("Export")}><FileText size={16}/>Export</button>
            <button className="top-tool" aria-label="Settings" onClick={()=>openPanel("Settings")}><Settings size={16}/></button>
          </div>
        </header>
        {panel && <WorkspaceDialog title={panel} close={()=>openPanel("")}>
          {panel==="Export" && <Reports />}
          {panel==="Impact Analysis" && <ImpactAnalysis />}
          {panel==="AI Assistant" && <AIAssistant />}
          {panel==="Code Detective" && <CodeDetective />}
          {panel==="Settings" && <dl className="settings-list">
            <dt>FastAPI :8000</dt><dd>{connected?"Connected":"Offline · Browser AST Mode"}</dd>
            <dt>AI mode</dt><dd>{import.meta.env.VITE_GEMINI_API_KEY?"Gemini":"Local AST"}</dd>
            <dt>Language adapters</dt><dd>{adapters.map(a=>a.name).join(" · ")}</dd>
          </dl>}
        </WorkspaceDialog>}
        <Fragment key={workspace.revision}>{renderPage()}</Fragment>
      </main>

      {notice && (
        <div className="toast" onClick={() => setNotice("")}>
          <CheckCircle2 size={17} /> {notice} <span>×</span>
        </div>
      )}
    </div>
  );
}

export default App;
