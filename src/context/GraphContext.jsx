import {
  createContext,
  useContext,
  useState,
  useMemo,
  useCallback
} from "react";

import {
  getMockGraph,
  fetchRepositoryGraph
} from "../services/graphService.js";

import {
  normalizeGraph,
  extractSourceFiles
} from "../utils/graphAdapter.js";

const GraphContext = createContext(null);

export function GraphProvider({ children }) {
  const [graph, setGraph] = useState(
    () => getMockGraph()
  );

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState(null);

  // Extract repository source code

  const sourceFiles = useMemo(
    () => extractSourceFiles(graph),
    [graph]
  );

  // Repository statistics

  const metrics = useMemo(() => {
    return {
      totalNodes: graph.nodes.length,

      totalEdges: graph.edges.length,

      totalLOC: graph.nodes.reduce(
        (total, node) => total + node.loc,
        0
      ),

      highComplexity: graph.nodes.filter(
        (node) => node.complexity > 10
      ).length,

      totalFolders: new Set(
        graph.nodes.map((node) => node.folder)
      ).size
    };
  }, [graph]);

  // Load graph from backend

  const loadRepository = useCallback(
    async (endpoint, options = {}) => {
      setLoading(true);
      setError(null);

      try {
        const result = await fetchRepositoryGraph(
          endpoint,
          options
        );

        setGraph(result);

        return result;

      } catch (err) {
        setError(err.message);
        return null;

      } finally {
        setLoading(false);
      }
    },
    []
  );

  // Accept graph from repository upload

  const updateGraph = useCallback((rawGraph) => {
    try {
      const normalized = normalizeGraph(rawGraph);

      setGraph(normalized);
      setError(null);

      return true;

    } catch (err) {
      setError(err.message);
      return false;
    }
  }, []);

  // Restore sample data

  const resetGraph = useCallback(() => {
    setGraph(getMockGraph());
    setError(null);
  }, []);

  const value = {
    graph,
    sourceFiles,
    metrics,
    loading,
    error,

    isMock: graph.repository?.isMock === true,

    loadRepository,
    updateGraph,
    resetGraph
  };

  return (
    <GraphContext.Provider value={value}>
      {children}
    </GraphContext.Provider>
  );
}

export function useGraph() {
  const context = useContext(GraphContext);

  if (!context) {
    throw new Error(
      "useGraph must be used inside GraphProvider"
    );
  }

  return context;
}