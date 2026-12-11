
import { useRef, useState } from "react";
import {
  Activity, ArrowUpRight, BrainCircuit, ChevronDown,
ChevronRight, Code2, Command, FileCode2, FileText, FolderGit2,
GitBranch, GitFork, LayoutDashboard, Network, Play,
Search, Settings, ShieldCheck, ShieldAlert, UploadCloud,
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

function App() {
  const [active, setActive] = useState("Overview");
  const [repo, setRepo] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState("");
  const fileRef = useRef(null);

  const navigation = [
    {
      title: "WORKSPACE",
      items: [
        { name: "Overview", icon: LayoutDashboard },
        { name: "Code Explorer", icon: Code2 },
        { name: "Architecture Map", icon: Network },
        { name: "Live Replay", icon: Play }
      ]
    },
    {
      title: "INTELLIGENCE",
      items: [
        { name: "Impact Analysis", icon: GitFork },
        { name: "AI Assistant", icon: BrainCircuit },
        { name: "Code Detective", icon: ShieldCheck },
        {name: "Reports", icon: FileText}
      ]
    }
  ];

  const projects = [
    { name: "e-commerce-api", lang: "Python", files: 42, functions: 128, color: "#a78bfa", status: "Analyzed" },
    { name: "student-management", lang: "Python", files: 26, functions: 84, color: "#60a5fa", status: "Analyzed" },
    { name: "payment-service", lang: "JavaScript", files: 18, functions: 56, color: "#fbbf24", status: "Pending" }
  ];

  const chooseFile = (file) => {
    if (!file) return;
    setRepo(file);
    setNotice(`${file.name} added successfully`);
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

    return (
      <div className="dashboard-content">
        <section className="welcome-section">
          <div>
            <div className="eyebrow">
              <span className="status-dot" /> DEVELOPER WORKSPACE
            </div>
            <h1>
              Understand your code.
              <br />
              <span>See the bigger picture.</span>
            </h1>
            <p>
              Explore architecture, trace execution and discover hidden dependencies.
            </p>
          </div>

          <div className="welcome-decoration">
            <div className="orbit orbit-one" />
            <div className="orbit orbit-two" />
            <div className="orbit-core"><Code2 size={35} /></div>
            <span className="orbit-label">AST ENGINE</span>
          </div>
        </section>

        <section className="stats-grid">
          {[
            { label: "Repositories", value: "03", change: "+1 this week", icon: FolderGit2, color: "purple" },
            { label: "Functions mapped", value: "268", change: "Across all projects", icon: GitBranch, color: "blue" },
            { label: "Dependencies", value: "412", change: "Graph connections", icon: Network, color: "pink" },
            { label: "Analysis status", value: "Ready", change: "Engine operational", icon: Zap, color: "green" }
          ].map((stat) => (
            <div className="stat-card" key={stat.label}>
              <div className={`stat-icon ${stat.color}`}>
                <stat.icon size={19} />
              </div>
              <span className="stat-label">{stat.label}</span>
              <strong className="stat-value">{stat.value}</strong>
              <span className="stat-change">{stat.change}</span>
            </div>
          ))}
        </section>

        <section className="content-grid">
          <div className="left-column">
            <div className="section-heading">
              <div>
                <h2>Import a repository</h2>
                <p>Start exploring your codebase in seconds.</p>
              </div>
              <span className="step-tag">STEP 01</span>
            </div>

            <div
              className={`upload-card ${dragging ? "dragging" : ""}`}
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
              onClick={() => fileRef.current.click()}
            >
              <input
                ref={fileRef}
                type="file"
                accept=".zip,.py,.js,.jsx,.ts,.tsx"
                hidden
                onChange={(e) => chooseFile(e.target.files[0])}
              />

              <div className="upload-icon"><UploadCloud size={27} /></div>
              <h3>{repo ? repo.name : "Drop your repository here"}</h3>
              <p>
                {repo
                  ? "Repository selected successfully."
                  : "Drag and drop a ZIP or source file, or browse your computer."}
              </p>

              <button
                className="primary-button"
                onClick={(e) => {
                  e.stopPropagation();
                  fileRef.current.click();
                }}
              >
                <Plus size={17} />
                {repo ? "Choose another file" : "Browse files"}
              </button>
              <span className="file-note">ZIP · PY · JS · JSX · TS · TSX</span>
            </div>

            <div className="section-heading projects-heading">
              <div>
                <h2>Recent projects</h2>
                <p>Your recently explored repositories.</p>
              </div>
              <button className="text-button" onClick={() => setNotice("Showing all projects")}>
                View all <ArrowUpRight size={15} />
              </button>
            </div>

            <div className="projects-card">
              {projects.map((project) => (
                <div className="project-row" key={project.name}>
                  <div className="project-icon" style={{ "--project-color": project.color }}>
                    <FileCode2 size={20} />
                  </div>
                  <div className="project-details">
                    <strong>{project.name}</strong>
                    <span>
                      {project.lang} <i /> {project.files} files <i /> {project.functions} functions
                    </span>
                  </div>
                  <span className={`project-status ${project.status === "Analyzed" ? "complete" : "pending"}`}>
                    {project.status === "Analyzed"
                      ? <CheckCircle2 size={13} />
                      : <Clock3 size={13} />}
                    {project.status}
                  </span>
                  <button
                    className="row-arrow"
                    onClick={() => {
                      setActive("Code Explorer");
                      setNotice(`Opened ${project.name}`);
                    }}
                  >
                    <ArrowUpRight size={17} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="right-column">
            <div className="section-heading">
              <div>
                <h2>Quick access</h2>
                <p>Jump into your tools.</p>
              </div>
            </div>

            <div className="quick-card">
              {[
                { name: "Architecture Map", desc: "Visualize function connections", icon: Network, color: "purple" },
                { name: "Live Execution", desc: "Replay code execution paths", icon: Play, color: "pink" },
                { name: "Impact Analysis", desc: "Discover affected components", icon: GitFork, color: "blue" },
                { name: "AI Code Assistant", desc: "Ask questions about your code", icon: BrainCircuit, color: "green" }
              ].map((item) => (
                <button
                  className="quick-item"
                  key={item.name}
                  onClick={() =>
                    handleNavigation(
                      item.name === "Live Execution"
                        ? "Live Replay"
                        : item.name === "AI Code Assistant"
                        ? "AI Assistant"
                        : item.name
                    )
                  }
                >
                  <div className={`quick-icon ${item.color}`}>
                    <item.icon size={19} />
                  </div>
                  <div>
                    <strong>{item.name}</strong>
                    <span>{item.desc}</span>
                  </div>
                  <ArrowUpRight size={16} className="quick-arrow" />
                </button>
              ))}
            </div>

            <div className="activity-card">
              <div className="activity-title">
                <h3>System status</h3>
                <span><i /> All systems normal</span>
              </div>
              <div className="system-row"><span>AST Parser</span><strong>Ready</strong></div>
              <div className="system-row"><span>Graph Engine</span><strong>Ready</strong></div>
              <div className="system-row"><span>Execution Engine</span><strong>Ready</strong></div>
              <div className="system-footer">
                <Activity size={15} /> TRACEVERSE CORE v1.0
              </div>
            </div>
          </div>
        </section>

        <footer className="dashboard-footer">
          <span>© 2026 TRACEVERSE · BUILT BY NEXORA</span>
          <span><Command size={13} /> Code intelligence, visualized.</span>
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
          <button className="nav-item" onClick={() => handleNavigation("Settings")}>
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
              <input placeholder="Search anything..." />
              <kbd>⌘ K</kbd>
            </div>
            <button className="icon-button"><Bell size={18} /></button>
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
