import {
  createContext,
  useContext,
  useState,
  useMemo,
  useCallback,
  useRef
} from "react";

import {
  ingestGitHubRepo as fetchRepo
} from "../utils/githubIngest";

import {
  sampleGraph,
  sampleProjects
} from "../data/sampleGraph";

import {
  mergeBackendOrLocalGraph
} from "../utils/codeParser";

import {
  fetchRepositoryGraph
} from "../services/graphService.js";

import {
  normalizeGraph,
  extractSourceFiles
} from "../utils/graphAdapter.js";

const GraphContext = createContext(null);

// Convert frontend/backend graph into visualization format

function adaptGraph(rawGraph, isMock = false) {
  return normalizeGraph({
    ...rawGraph,

    repository: {
      ...(rawGraph.project || {}),
      ...(rawGraph.repository || {}),
      isMock
    },

    sourceFiles: {
      ...(rawGraph.files || {}),
      ...(rawGraph.sourceFiles || {})
    },

    nodes: (rawGraph.nodes || []).map((node) => ({
      ...node,

      type: node.type || node.kind || "module",

      loc: node.loc ?? node.metrics?.loc ?? 0,

      complexity:
        node.complexity ??
        node.metrics?.complexity ??
        0,

      sourceCode:
        node.sourceCode ??
        node.code ??
        null
    })),

    edges: (rawGraph.edges || [])
      .filter((edge) => edge.source != null && edge.target != null)
      .map((edge) => ({
        ...edge,
        type: edge.type || edge.kind || "dependency"
      }))
  });
}

// Preserve frontend-compatible fields for incoming graphs

function prepareGraph(rawGraph, isMock = false) {
  return {
    ...rawGraph,

    project: rawGraph.project || {
      name: rawGraph.repository?.name || "Repository",
      language: rawGraph.repository?.language || "Unknown"
    },

    repository: {
      ...(rawGraph.project || {}),
      ...(rawGraph.repository || {}),
      isMock
    },

    files: {
      ...(rawGraph.sourceFiles || {}),
      ...(rawGraph.files || {})
    },

    nodes: (rawGraph.nodes || []).map((node) => ({
      ...node,

      kind: node.kind || node.type || "module",

      metrics: {
        ...node.metrics,

        loc: node.metrics?.loc ?? node.loc ?? 0,

        complexity:
          node.metrics?.complexity ??
          node.complexity ??
          0
      }
    })),

    edges: (rawGraph.edges || []).map((edge) => ({
      ...edge,
      kind: edge.kind || edge.type || "dependency"
    })),

    districts: rawGraph.districts || [],
    workflows: rawGraph.workflows || [],
    warnings: rawGraph.warnings || []
  };
}

export function GraphProvider({ children, onNavigate }) {
  const [graphData, setGraphData] = useState(
    () => prepareGraph(sampleGraph, true)
  );

  const [location, setLocation] = useState({});

  const [parseStatus, setParseStatus] =
    useState("Sample loaded");

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState(null);

  const revision = useRef(0);

  // Shared visualization graph derived from graphData

  const graph = useMemo(
    () =>
      adaptGraph(
        graphData,
        graphData.repository?.isMock === true
      ),
    [graphData]
  );

  // Extract repository source code

  const sourceFiles = useMemo(
    () => extractSourceFiles(graph),
    [graph]
  );

  // Repository statistics

  const metrics = useMemo(() => ({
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

  }), [graph]);

  // Common ingestion workflow

  const ingest = useCallback(async (loader) => {
    const request = ++revision.current;

    setLoading(true);
    setError(null);
    setParseStatus("Analyzing…");

    try {
      const result = await loader((status) => {
        if (request === revision.current) {
          setParseStatus(status);
        }
      });

      if (request !== revision.current) {
        return false;
      }

      const prepared = prepareGraph(result, false);

      // Validate visualization compatibility

      adaptGraph(prepared);

      setGraphData(prepared);

      setLocation({
        activeFile: Object.keys(prepared.files)[0],
        activeLine: 1
      });

      setParseStatus(
        prepared.warnings?.length
          ? "Parsed with warnings: " +
            prepared.warnings.join("; ")
          : "Parsed"
      );

      return true;

    } catch (err) {
      if (request === revision.current) {
        setError(err.message);
        setParseStatus(err.message);
      }

      return false;

    } finally {
      if (request === revision.current) {
        setLoading(false);
      }
    }
  }, []);

  // File, folder and ZIP upload

  const ingestFile = useCallback(
    (file) =>
      ingest((progress) =>
        mergeBackendOrLocalGraph(
          file,
          import.meta.env.VITE_API_URL ||
            import.meta.env.VITE_API_BASE_URL,
          progress
        )
      ),
    [ingest]
  );

  // GitHub repository ingestion

  const ingestGitHubRepo = useCallback(
    (url) =>
      ingest((progress) =>
        fetchRepo(
          url,
          import.meta.env.VITE_API_URL ||
            import.meta.env.VITE_API_BASE_URL,
          progress
        )
      ),
    [ingest]
  );

  // Load sample project

  const loadSampleProject = useCallback((id) => {
    if (!sampleProjects[id]) {
      setError("Sample project not found");
      return;
    }

    revision.current++;

    setGraphData(
      prepareGraph(sampleProjects[id], true)
    );

    setLocation({});
    setLoading(false);
    setError(null);
    setParseStatus("Sample loaded");

  }, []);

  // Direct backend graph loading

  const loadRepository = useCallback(
    async (endpoint, options = {}) => {
      let loadedGraph = null;

      const success = await ingest(async () => {
        loadedGraph = await fetchRepositoryGraph(
          endpoint,
          options
        );

        return loadedGraph;
      });

      return success ? loadedGraph : null;
    },
    [ingest]
  );

  // Accept graph from external components

  const updateGraph = useCallback((rawGraph) => {
    try {
      const prepared = prepareGraph(
        rawGraph,
        rawGraph.repository?.isMock === true
      );

      adaptGraph(
        prepared,
        prepared.repository.isMock
      );

      revision.current++;

      setGraphData(prepared);

      setLocation({
        activeFile: Object.keys(prepared.files)[0],
        activeLine: 1
      });

      setLoading(false);
      setError(null);
      setParseStatus("Parsed");

      return true;

    } catch (err) {
      setError(err.message);
      return false;
    }
  }, []);

  // Restore sample graph

  const resetGraph = useCallback(() => {
    loadSampleProject("e-commerce-api");
  }, [loadSampleProject]);

  // Navigate to source code location

  const navigateToLocation = useCallback(
    (activeFile, activeLine, selectedNodeId) => {
      setLocation({
        activeFile,
        activeLine,
        selectedNodeId
      });

      onNavigate?.("Code Explorer");
    },
    [onNavigate]
  );

  const value = {
    // Linisha's frontend interface

    graphData,
    setGraphData,
    ...location,

    ingestFile,
    ingestGitHubRepo,
    loadSampleProject,

    availableProjects: Object.values(sampleProjects),

    navigateToLocation,
    parseStatus,

    // Brinda's visualization interface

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