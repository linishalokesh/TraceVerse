import {useEffect, useState} from "react";
import {useGraph} from "../context/useGraph";

const HISTORY_KEY = "traceverse.browser-history.v1";
function readHistory() {
  try {
    const items = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
    return Array.isArray(items) ? items.filter(item => item?.graph && item?.repo_id) : [];
  } catch { return []; }
}
function persistHistory(items) {
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify(items)); return true; }
  catch { return false; }
}

export default function RepositoryPanel({connected, refresh, onOpen, github, children}) {
  const {listRepositories, openRepository, deleteRepository, loadLocalRepository, loading, repoId, resetGraph, graphData, updateGraph} = useGraph();
  const [repos, setRepos] = useState([]);
  const [history, setHistory] = useState(readHistory);
  const [storageWarning, setStorageWarning] = useState("");
  useEffect(() => {
    if (loading || !graphData || graphData.repository?.isMock || graphData.repo_id || !graphData.project?.name) return;
    const name = graphData.project.name;
    const id = "browser:" + (graphData.historySource || name);
    setHistory(previous => {
      if (previous.some(item => item.repo_id === id && item.graph === graphData)) return previous;
      return [{repo_id:id, repo_name:name, source:"Browser AST", graph:graphData}, ...previous.filter(item => item.repo_id !== id)];
    });
  }, [graphData, loading]);
  useEffect(() => {
    setStorageWarning(persistHistory(history) ? "" : "Browser storage is full or unavailable. History is available until this page is closed.");
  }, [history]);
  const [path, setPath] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    if (!connected) return;
    let active = true;
    listRepositories().then(items => {
      if (active) {setRepos(items); setError("");}
    }).catch(e => {if (active) setError(e.message);});
    return () => {active = false;};
  }, [connected, refresh, listRepositories]);

  async function remove(repo) {
    if (!window.confirm("Remove the saved analysis of " + repo.repo_name + "?")) return;
    try {
      await deleteRepository(repo.repo_id);
      setRepos(items => items.filter(item => item.repo_id !== repo.repo_id));
      if (repoId === repo.repo_id) resetGraph();
    } catch (e) { setError(e.message); }
  }

  return <section className="saved-repositories">
    <div className="ingest-fields">{github}
    <form onSubmit={async event => {
      event.preventDefault();
      if (await loadLocalRepository(path)) onOpen();
    }}>
      <input aria-label="Local folder path" placeholder="Local folder path on the FastAPI host" value={path} onChange={e=>setPath(e.target.value)}/>
      <button disabled={!connected || loading || !path.trim()}>Analyze Local Folder Path</button>
    </form></div>
    {children}
    <h2>Analyzed Repositories</h2>
    {error && <p role="alert">{error}</p>}
    {storageWarning && <p role="status">{storageWarning}</p>}
    {!connected && <p>Browser analyses are saved on this device. Connect FastAPI for server-saved repositories and local paths.</p>}
    {history.length === 0 && (!connected || repos.length === 0) && <p>No saved analyses yet.</p>}
    {history.map(repo => <div key={repo.repo_id}>
      <button disabled={loading} onClick={()=>{if(updateGraph(repo.graph))onOpen()}}>
        <strong>{repo.repo_name}</strong> <small>{repo.source}</small>
      </button>
      <button disabled={loading} aria-label={"Delete browser analysis " + repo.repo_name} onClick={()=>{
        if (window.confirm("Remove the saved analysis of " + repo.repo_name + "?")) setHistory(items=>items.filter(item=>item.repo_id!==repo.repo_id));
      }}>Delete</button>
    </div>)}
    {connected && repos.map(repo => <div key={repo.repo_id}>
        <button disabled={loading} onClick={async()=>{if(await openRepository(repo.repo_id))onOpen()}}>
          <strong>{repo.repo_name}</strong> <small>{repo.source}</small>
        </button>
        <button disabled={loading} aria-label={"Delete analysis " + repo.repo_name} onClick={()=>remove(repo)}>Delete</button>
      </div>)}
  </section>;
}
