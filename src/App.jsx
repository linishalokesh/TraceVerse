
import { useRef, useState } from "react";
import {
  Activity, ArrowUpRight, BrainCircuit, ChevronDown,Dna,
  ChevronRight, Code2, Command, FileCode2, FileText, FolderGit2,
  GitBranch, GitFork, LayoutDashboard, Network, Play,
  Search, Settings, ShieldCheck, UploadCloud,
  Zap, Clock3, CheckCircle2, Plus, Bell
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
  const [repo, setRepo] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const fileRef = useRef(null);

  const navigation = [
    {
      title: "WORKSPACE",
      items: [
        { name: "Overview", icon: LayoutDashboard },
        { name: "Code Explorer", icon: Code2 },
        { name: "Architecture Map", icon: Network },
        { name: "Live Replay", icon: Play },
        {name: "Code DNA",icon: Dna},
      ]
    },
    {
      title: "INTELLIGENCE",
      items: [
        { name: "Impact Analysis", icon: GitFork },
        { name: "AI Assistant", icon: BrainCircuit },
        { name: "Code Detective", icon: ShieldCheck },
        { name: "Reports", icon: FileText }
      ]
    }
  ];

  const projects = [
    { name: "e-commerce-api", lang: "Python", files: 42, functions: 128, color: "#c58a36", status: "Analyzed" },
    { name: "student-management", lang: "Python", files: 26, functions: 84, color: "#85827c", status: "Analyzed" },
    { name: "payment-service", lang: "JavaScript", files: 18, functions: 56, color: "#c58a36", status: "Pending" }
  ];

  const chooseFile = (file) => {
    if (!file) return;
    setRepo(file);
    setNotice(`${file.name} selected successfully`);
  };

  const handleNavigation = (name) => {
    setActive(name);
    if (name !== "Overview") {
      setNotice(`${name} workspace selected`);
    }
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
              <p>Workspace settings are coming soon.</p>
            </div>
          </div>
        </div>
      );
    }

    const quickLinks = [
      { name: "Architecture Map", desc: "Visualize system connections", icon: Network },
      { name: "Live Replay", desc: "Explore execution paths", icon: Play },
      { name: "Impact Analysis", desc: "Discover affected components", icon: GitFork },
      { name: "AI Assistant", desc: "Ask questions about code", icon: BrainCircuit }
    ];

    return (
      <div className="dashboard-content overview-page">

        {/* HERO */}
        <section className="overview-hero">
          <div className="hero-content">
            <div className="eyebrow">
              <span className="status-dot" />
              DEVELOPER INTELLIGENCE PLATFORM
            </div>

            <h1>
              SEE THE SYSTEM.
              <br />
              <span>NOT JUST THE CODE.</span>
            </h1>

            <p>
              Understand how your codebase works. Explore architecture,
              trace execution and uncover hidden dependencies.
            </p>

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

            <div className="hero-meta">
              <span>BUILT FOR DEVELOPERS</span>
              <span>TRACEVERSE / 001</span>
            </div>
          </div>

          <div className="hero-visual">
            <div className="visual-header">
              <span>FIG 01 / CODE STRUCTURE</span>
              <span>JS · 001</span>
            </div>

            <div className="code-window">
              <div className="code-window-top">
                <div className="window-dots"><i /><i /><i /></div>
                <span>src / application.js</span>
                <span className="code-file-type">JS</span>
              </div>

              <div className="code-lines">
                <div><span>01</span><b>import</b> {`{`} Engine {`}`} <b>from</b> <em>'./core'</em></div>
                <div><span>02</span></div>
                <div><span>03</span><b>const</b> system = <b>new</b> Engine()</div>
                <div><span>04</span></div>
                <div><span>05</span>system.<em>initialize</em>()</div>
                <div><span>06</span><b>await</b> system.<em>trace</em>()</div>
                <div><span>07</span></div>
                <div className="code-highlight"><span>08</span><b>return</b> system.<em>insights</em></div>
              </div>

              <div className="code-window-footer">
                <span><i /> EDITOR VIEW</span>
                <span>UTF-8</span>
              </div>
            </div>

            <div className="visual-caption">
              A different perspective on your codebase.
            </div>
          </div>
        </section>

        {/* METRICS */}
        <section className="overview-metrics">
          <div className="section-label">
            PLATFORM OVERVIEW <span>/ AT A GLANCE</span>
          </div>

          <div className="metrics-grid">
            <div className="metric">
              <span>01 / REPOSITORIES</span>
              <strong>03</strong>
              <small>Sample workspaces</small>
            </div>
            <div className="metric">
              <span>02 / FUNCTIONS</span>
              <strong>268</strong>
              <small>Sample project data</small>
            </div>
            <div className="metric">
              <span>03 / CONNECTIONS</span>
              <strong>412</strong>
              <small>Illustrative graph data</small>
            </div>
            <div className="metric">
              <span>04 / ENVIRONMENT</span>
              <strong className="metric-status">READY</strong>
              <small>Prototype interface</small>
            </div>
          </div>
        </section>

        {/* MAIN WORKSPACE */}
        <section className="overview-workspace">
          <div className="workspace-main">
            <div className="section-heading">
              <div>
                <span className="section-label">YOUR WORKSPACE / 01</span>
                <h2>Recent projects</h2>
                <p>Your sample repository workspaces.</p>
              </div>

              <button
                className="text-button"
                onClick={() => setNotice("Showing sample projects")}
              >
                View all <ArrowUpRight size={15} />
              </button>
            </div>

            <div className="project-list">
              {projects.map((project, index) => (
                <div className="project-row" key={project.name}>
                  <span className="project-number">0{index + 1}</span>

                  <div
                    className="project-icon"
                    style={{ "--project-color": project.color }}
                  >
                    <FileCode2 size={19} />
                  </div>

                  <div className="project-info">
                    <strong>{project.name}</strong>
                    <span>
                      {project.lang} · {project.files} files · {project.functions} functions
                    </span>
                  </div>

                  <span className={`project-status ${project.status === "Analyzed" ? "complete" : "pending"}`}>
                    {project.status === "Analyzed"
                      ? <CheckCircle2 size={13} />
                      : <Clock3 size={13} />}
                    {project.status}
                  </span>

                  <button
                    className="project-open"
                    aria-label={`Open ${project.name}`}
                    onClick={() => {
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
                chooseFile(e.dataTransfer.files[0]);
              }}
            >
              <input
                ref={fileRef}
                type="file"
                accept=".zip,.py,.js,.jsx,.ts,.tsx"
                hidden
                onChange={(e) => chooseFile(e.target.files[0])}
              />

              <div className="upload-symbol">
                <UploadCloud size={23} />
              </div>

              <div className="upload-copy">
                <strong>{repo ? repo.name : "Bring your codebase into focus."}</strong>
                <p>
                  {repo
                    ? "File selected. Repository analysis is not connected yet."
                    : "Select a ZIP or source file to add it to this prototype."}
                </p>
              </div>

              <button
                className="upload-button"
                onClick={() => fileRef.current?.click()}
              >
                {repo ? "Change file" : "Select files"} <Plus size={15} />
              </button>
            </div>
          </div>

          {/* SIDE PANEL */}
          <aside className="workspace-side">
            <span className="section-label">QUICK ACCESS / 02</span>
            <h2>Go deeper.</h2>

            <div className="quick-links">
              {quickLinks.map((item, index) => {
                const Icon = item.icon;

                return (
                  <button
                    className="quick-link"
                    key={item.name}
                    onClick={() => handleNavigation(item.name)}
                  >
                    <span className="quick-number">0{index + 1}</span>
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

            <div className="system-note">
              <div className="system-note-top">
                <ShieldCheck size={17} />
                <span>ENVIRONMENT STATUS</span>
              </div>
              <strong>Prototype environment ready</strong>
              <p>
                Interface and sample workspaces are available.
                Live repository analysis is not connected yet.
              </p>
            </div>
          </aside>
        </section>

        <footer className="overview-footer">
          <span>TRACEVERSE © 2026</span>
          <span>BUILT BY NEXORA</span>
          <span>CODE INTELLIGENCE, VISUALIZED.</span>
        </footer>
      </div>
    );
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon"><Activity size={23} /></div>
          <div>
            <h2>TRACE<span>VERSE</span></h2>
            <p>CODE INTELLIGENCE STUDIO</p>
          </div>
        </div>

        <div className="workspace-select">
          <div className="workspace-avatar">N</div>
          <div className="workspace-info">
            <strong>NEXORA</strong>
            <span>Team Workspace</span>
          </div>
          <ChevronDown size={16} />
        </div>

        <div className="nav-container">
          {navigation.map((group) => (
            <div className="nav-group" key={group.title}>
              <p className="nav-heading">{group.title}</p>

              {group.items.map(({ name, icon: Icon }) => (
                <button
                  key={name}
                  className={`nav-item ${active === name ? "active" : ""}`}
                  onClick={() => handleNavigation(name)}
                >
                  <Icon size={18} />
                  <span>{name}</span>
                  {name === "Live Replay" && <span className="live-dot" />}
                </button>
              ))}
            </div>
          ))}
        </div>

        <div className="sidebar-bottom">
          <button
            className={`nav-item ${active === "Settings" ? "active" : ""}`}
            onClick={() => handleNavigation("Settings")}
          >
            <Settings size={18} /> Settings
          </button>

          <div className="user-profile">
            <div className="user-avatar">LL</div>
            <div className="user-info">
              <strong>Linisha Lokesh</strong>
              <span>Developer</span>
            </div>
            <ChevronDown size={15} />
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
  placeholder="Search projects..."
  value={search}
  onChange={(e) => setSearch(e.target.value)}
  onKeyDown={(e) => {
    if (e.key === "Enter") {
      const result = projects.find((p) =>
        p.name.toLowerCase().includes(search.toLowerCase())
      );

      if (result) {
        setActive("Code Explorer");
        setNotice(`Opening ${result.name}`);
      } else {
        setNotice("No matching project found");
      }
    }
  }}
/>
              <kbd>⌘ K</kbd>
            </div>

            <button
              className="icon-button"
              onClick={() => setNotice("You're all caught up")}
              aria-label="Notifications"
            >
              <Bell size={18} />
            </button>

            <div className="top-avatar">LL</div>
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
