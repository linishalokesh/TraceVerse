import { useCallback, createContext, useContext, useState, useRef } from "react";
import { ingestGitHubRepo as fetchRepo } from "../utils/githubIngest";
import { sampleGraph, sampleProjects } from "../data/sampleGraph";
import { mergeBackendOrLocalGraph } from "../utils/codeParser";
const Context = createContext(null);
// oxlint-disable-next-line react/only-export-components
export const useGraph = () => useContext(Context);
export function GraphProvider({ children, onNavigate }) {
  const [graphData, setGraphData] = useState(sampleGraph),
    [location, setLocation] = useState({});
  const [parseStatus, setParseStatus] = useState("Sample loaded");
  const revision = useRef(0);
  async function ingest(loader) {
    const request = ++revision.current;
    try {
      setParseStatus("Analyzing…");
      const graph = await loader((status) => {
        if (request === revision.current) setParseStatus(status);
      });
      if (request !== revision.current) return;
      setGraphData(graph);
      setLocation({ activeFile: Object.keys(graph.files)[0], activeLine: 1 });
      setParseStatus(
        graph.warnings?.length
          ? "Parsed with warnings: " + graph.warnings.join("; ")
          : "Parsed",
      );
      return true;
    } catch (error) {
      if (request === revision.current) setParseStatus(error.message);
      return false;
    }
  }
  const ingestFile = (file) =>
    ingest((progress) =>
      mergeBackendOrLocalGraph(file, import.meta.env.VITE_API_URL, progress),
    );
  const ingestGitHubRepo = (url) =>
    ingest((progress) =>
      fetchRepo(url, import.meta.env.VITE_API_URL, progress),
    );
  const loadSampleProject = (id) => {
    revision.current++;
    setGraphData(sampleProjects[id]);
    setLocation({});
    setParseStatus("Sample loaded");
  };
  const navigateToLocation=useCallback((activeFile, activeLine, selectedNodeId)=>{
    setLocation({ activeFile, activeLine, selectedNodeId });
    onNavigate("Code Explorer");
  },[onNavigate])
  return (
    <Context.Provider
      value={{
        graphData,
        setGraphData,
        ...location,
        ingestFile,
        ingestGitHubRepo,
        loadSampleProject,
        availableProjects: Object.values(sampleProjects),
        navigateToLocation,
        parseStatus,
      }}
    >
      {children}
    </Context.Provider>
  );
}
