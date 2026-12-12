import {useEffect, useState} from "react";
import {useGraph} from "../context/useGraph";

export default function RepositoryPanel({connected, refresh, onOpen, github, children}) {
  const {listRepositories, openRepository, deleteRepository, loadLocalRepository, loading, repoId, resetGraph} = useGraph();
  const [repos, setRepos] = useState([]);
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
    {!connected ? <p>Connect FastAPI to open saved repositories and analyze local paths.</p> :
      repos.length === 0 ? <p>No saved analyses yet.</p> :
      repos.map(repo => <div key={repo.repo_id}>
        <button disabled={loading} onClick={async()=>{if(await openRepository(repo.repo_id))onOpen()}}>
          <strong>{repo.repo_name}</strong> <small>{repo.source}</small>
        </button>
        <button disabled={loading} aria-label={"Delete analysis " + repo.repo_name} onClick={()=>remove(repo)}>Delete</button>
      </div>)}
  </section>;
}
