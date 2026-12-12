import {useEffect, useState} from "react";
import {useGraph} from "../context/useGraph";

export default function RepositoryPanel({connected, refresh, onOpen, onDNA, github, children}) {
  const {listRepositories, openRepository, loadLocalRepository, loading, history, storageWarning, updateGraph} = useGraph();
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
      <button disabled={loading} aria-label={"Code DNA for " + repo.repo_name} onClick={()=>{if(updateGraph(repo.graph))onDNA()}}>Code DNA</button>
    </div>)}
    {connected && repos.map(repo => <div key={repo.repo_id}>
        <button disabled={loading} onClick={async()=>{if(await openRepository(repo.repo_id))onOpen()}}>
          <strong>{repo.repo_name}</strong> <small>{repo.source}</small>
        </button>
        <button disabled={loading} aria-label={"Code DNA for " + repo.repo_name} onClick={async()=>{if(await openRepository(repo.repo_id))onDNA()}}>Code DNA</button>
      </div>)}
  </section>;
}
