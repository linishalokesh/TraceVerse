import "./studio.css";
import { adapters } from "./utils/codeParser";
import { GraphProvider, useGraph } from "./context/GraphContext";

import { useRef, useState, useEffect } from "react";
import {
  Activity,
  ArrowUpRight,
  BrainCircuit,
  Dna,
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
  ShieldCheck,
  UploadCloud,
  Clock3,
  CheckCircle2,
  Plus,
} from "lucide-react";

import "./App.css";
import CodeExplorer from "./pages/CodeExplorer";
import LiveReplay from "./pages/LiveReplay";
import ImpactAnalysis from "./pages/ImpactAnalysis";
import AIAssistant from "./pages/AIAssistant";
import ArchitectureMap from "./pages/ArchitectureMap";
import CodeDetective from "./pages/CodeDetective";
import Reports from "./pages/Reports";
import CodeDNA from "./pages/CodeDNA";

function App() {
  const [active, setActive] = useState("Overview");
  return (
    <GraphProvider onNavigate={setActive}>
      <Workspace active={active} setActive={setActive} />
    </GraphProvider>
  );
}
function Workspace({ active, setActive }) {
  const {
    graphData: g,
    ingestFile,
    parseStatus,
    ingestGitHubRepo,
    loadSampleProject,
    availableProjects,
    navigateToLocation,
  } = useGraph();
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
        { name: "Code Explorer", icon: Code2 },
        { name: "Architecture Map", icon: Network },
        { name: "Live Replay", icon: Play },
        { name: "Code DNA", icon: Dna },
      ],
    },
    {
      title: "Intelligence",
      items: [
        { name: "Impact Analysis", icon: GitFork },
        { name: "AI Assistant", icon: BrainCircuit },
        { name: "Code Detective", icon: ShieldCheck },
        { name: "Reports", icon: FileText },
      ],
    },
  ];

  const projects = availableProjects.map((p) => ({
    name: p.project.name,
    lang: p.project.language,
    files: Object.keys(p.files).length,
    functions: p.nodes.filter((n) => ["function", "procedure"].includes(n.kind))
      .length,
    color: "var(--accent)",
    status: "Analyzed",
  }));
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
  function go(n) {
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
    if (active === "Code Explorer") return <CodeExplorer />;
    if (active === "Live Replay") return <LiveReplay />;
    if (active === "Impact Analysis") return <ImpactAnalysis />;
    if (active === "AI Assistant") return <AIAssistant />;
    if (active === "Architecture Map") return <ArchitectureMap />;
    if (active === "Code Detective") return <CodeDetective />;
    if (active === "Reports") return <Reports />;
    if (active === "Code DNA") return <CodeDNA />;

    if (active === "Settings") {
      return (
        <div className="dashboard-content">
          <div className="section-heading">
            <div>
              <span className="section-label">WORKSPACE / CONFIGURATION</span>
              <h2>Settings</h2>
              <p>
                Adapters: {adapters.map((a) => a.name).join(", ")}
                <br />
                AI:{" "}
                {import.meta.env.VITE_GEMINI_API_KEY
                  ? "Gemini configured"
                  : "Local AST"}
                <br />
                Backend: {import.meta.env.VITE_API_URL || "Browser analysis"}
              </p>
            </div>
          </div>
        </div>
      );
    }

    const quickLinks = [
      {
        name: "Architecture Map",
        desc: "Visualize system connections",
        icon: Network,
      },
      { name: "Live Replay", desc: "Explore execution paths", icon: Play },
      {
        name: "Impact Analysis",
        desc: "Discover affected components",
        icon: GitFork,
      },
      {
        name: "AI Assistant",
        desc: "Ask questions about code",
        icon: BrainCircuit,
      },
    ];

    return (
      <div className="dashboard-content overview-page">
        {/* HERO */}
        <section className="overview-hero">
          <div className="hero-content">
            <div className="eyebrow">TRACEVERSE / CODE INTELLIGENCE</div>
            <h1>See the system.<br/><span>Not just the code.</span></h1>
            <p>Understand how your codebase works. Explore architecture, trace execution and uncover hidden dependencies.</p>

            <div className="hero-actions">
              <button
                className="primary-button"
                onClick={() => handleNavigation("Code Explorer")}
              >
                Explore codebase <ArrowUpRight size={16} />
              </button>

              <button
                className="text-button"
                onClick={() => handleNavigation("Architecture Map")}
              >
                View architecture <Network size={15} />
              </button>
            </div>


          </div>

          <div className="hero-visual overview-editor">
            <div className="visual-header"><span>Source preview</span><span>{g.project.language}</span></div>
            {Object.entries(g.files).slice(0, 1).map(([file, source]) => (
              <div className="overview-code-window" key={file}>
                <button className="overview-code-tab" onClick={() => navigateToLocation(file, 1)}><FileCode2 size={14}/><span>{file}</span><ArrowUpRight size={14}/></button>
                <pre>{String(source).split("\n").slice(0, 8).map((line, i) => <span className="overview-code-line" key={i}><i>{String(i + 1).padStart(2, "0")}</i><code>{line || " "}</code></span>)}</pre>
                <div className="overview-code-footer"><span>Active repository</span><span>UTF-8</span></div>
              </div>
            ))}
          </div>
        </section>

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
                  g.nodes.filter((n) =>
                    ["procedure", "function"].includes(n.kind),
                  ).length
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
              <strong className="metric-status">Ready</strong>
              <small>Local workspace</small>
            </div>
          </div>
        </section>

        {/* MAIN WORKSPACE */}
        <section className="overview-workspace">
          <div className="workspace-main">
            <div className="section-heading">
              <div>
                
                <h2>Sample projects</h2>
                <p>Open a sample or import your own code.</p>
              </div>


            </div>

            <div className="project-list">
              {projects.map((project) => (
                <div className="project-row" key={project.name}>

                  <div
                    className="project-icon"
                    style={{ "--project-color": project.color }}
                  >
                    <FileCode2 size={19} />
                  </div>

                  <div className="project-info">
                    <strong>{project.name}</strong>
                    <span>
                      {project.lang} · {project.files} files ·{" "}
                      {project.functions} functions
                    </span>
                  </div>

                  <span
                    className={`project-status ${project.status === "Analyzed" ? "complete" : "pending"}`}
                  >
                    {project.status === "Analyzed" ? (
                      <CheckCircle2 size={13} />
                    ) : (
                      <Clock3 size={13} />
                    )}
                    {project.status}
                  </span>

                  <button
                    className="project-open"
                    aria-label={`Open ${project.name}`}
                    onClick={() => {
                      loadSampleProject(project.name);
                      setRepo(null);
                      handleNavigation("Code Explorer");
                      setNotice(`Opened ${project.name} workspace`);
                    }}
                  >
                    <ArrowUpRight size={17} />
                  </button>
                </div>
              ))}
            </div>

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
                chooseFile(
                  e.dataTransfer.files.length === 1
                    ? e.dataTransfer.files[0]
                    : e.dataTransfer.files,
                );
              }}
            >
              <input
                ref={fileRef}
                type="file"
                accept=".zip,.py,.js,.jsx,.ts,.tsx,.java,.cbl,.cob,.sql,.f90"
                hidden
                onChange={(e) => chooseFile(e.target.files[0])}
              />

              <div className="upload-symbol">
                <UploadCloud size={23} />
              </div>

              <div className="upload-copy">
                <strong>
                  {repo ? repo.name : "Import a codebase"}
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
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    ingestGitHubRepo(url).then((ok) => {
                      if (ok) setRepo({ name: url });
                    });
                  }}
                >
                  <input
                    aria-label="GitHub repository"
                    placeholder="owner/repository"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                  />
                  <button disabled={!url.trim()}>Analyze GitHub Repo</button>
                </form>
              </div>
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
                    onClick={() => handleNavigation(item.name)}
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
          <button
            className={`nav-item ${active === "Settings" ? "active" : ""}`}
            aria-label="Settings"
            title="Settings"
            onClick={() => handleNavigation("Settings")}
          >
            <Settings size={18} /> <span>Settings</span>
          </button>

          <div className="user-profile">
            <div className="user-avatar">LL</div>
            <div className="user-info">
              <strong>Linisha Lokesh</strong>
              <span>Developer</span>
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



            
          </div>
        </header>

        {renderPage()}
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
