import {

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
  checkBackendHealth, listRepositories, loadLocalRepository, deleteRepository,
  getRepositoryGraph, fetchRepositoryFile,
  fetchRepositoryGraph,
  loadGitRepository,
  loadZipRepository
} from "../services/graphService.js";

import {
  normalizeGraph,
  extractSourceFiles
} from "../utils/graphAdapter.js";

import { GraphContext } from "./useGraph";

// Prepare graph for existing frontend components

function prepareGraph(rawGraph, isMock = false) {
  const normalized = normalizeGraph({
    ...rawGraph,

    repository: {
      ...(rawGraph.project || {}),
      ...(rawGraph.repository || {}),
      isMock
    }
  });

  return {
    ...normalized,

    files: { ...Object.fromEntries((rawGraph.sourcePaths || []).map(path => [path, undefined])), ...normalized.sourceFiles },

    // Preserve unresolved local-parser edges

    edges: (rawGraph.edges || []).map((edge) => {
      const originalType =
        edge.originalType ||
        edge.type ||
        edge.kind ||
        "dependency";

      const types = {
        calls: "call",
        imports: "import",
        inherits: "inheritance"
      };

      const type = types[originalType] || originalType;

      return {
        ...edge,
        originalType,
        type,
        kind: type
      };
    })
  };
}

// Convert graph into visualization format

function adaptGraph(rawGraph, isMock = false) {
  return normalizeGraph({
    ...rawGraph,

    repository: {
      ...(rawGraph.repository || {}),
      isMock
    }
  });
}

// Check whether backend produced Python symbols

function hasPythonGraph(graph) {
  return graph.nodes.some(
    (node) =>
      node.language?.toLowerCase() === "python" &&
      ["module", "class", "function", "method"].includes(
        node.type
      )
  );
}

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

  // Shared visualization graph

  const graph = useMemo(
    () =>
      adaptGraph(
        graphData,
        graphData.repository?.isMock === true
      ),
    [graphData]
  );

  // Repository source code

  const sourceFiles = useMemo(
    () => extractSourceFiles(graph),
    [graph]
  );

  // Repository statistics

  const metrics = useMemo(() => ({
    totalNodes: graph.nodes.length,

    totalEdges: graph.edges.length,

    totalLOC:
      graph.stats?.total_loc ??
      Object.values(sourceFiles).reduce(
        (total, source) =>
          total + source.split(/\r?\n/).length,
        0
      ),

    highComplexity: graph.nodes.filter(
      (node) => node.complexity > 10
    ).length,

    totalFolders: new Set(
      graph.nodes
        .filter((node) => node.file)
        .map((node) => node.folder)
    ).size

  }), [graph, sourceFiles]);

  // Keep browser history across page changes, even if localStorage is full.
  const [history, setHistory] = useState(readHistory);
  const [storageWarning, setStorageWarning] = useState("");
  const saveAnalysis = useCallback(graph => {
    const name = graph.project?.name;
    if (!name || graph.repo_id || graph.repository?.isMock) return;
    const id = "browser:" + (graph.historySource || name);
    const items = [
      {repo_id:id, repo_name:name, source:"Browser AST", graph},
      ...history.filter(item => item.repo_id !== id)
    ];
    setHistory(items);
    setStorageWarning(persistHistory(items) ? "" :
      "Browser storage is full or unavailable. History is available until this page is closed.");
  }, [history]);

  // Common repository ingestion workflow

  const ingest = useCallback(async (loader) => {
    const request = ++revision.current;

    setLoading(true);
    setError(null);
    setParseStatus("Analyzing...");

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

      saveAnalysis(prepared);
      setGraphData(prepared);

      setLocation({
        activeFile: Object.keys(prepared.files)[0],
        activeLine: 1
      });

      const engine = prepared.repo_id && !prepared.browserParsed
        ? "Python backend"
        : "Local parser";

      setParseStatus(
        prepared.warnings?.length
          ? `${engine}: Parsed with ${prepared.warnings.length} warning(s)`
          : `${engine}: Parsed successfully`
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
  }, [saveAnalysis]);

  // File, folder and ZIP ingestion

  const ingestFile = useCallback(
    (input) =>
      ingest(async (progress) => {

        // Identify a single uploaded file

        const file =
          input instanceof File
            ? input
            : input?.length === 1
              ? input[0]
              : null;

        // Use FastAPI for ZIP repositories

        if (
          file &&
          file.name.toLowerCase().endsWith(".zip")
        ) {
          try {
            const result = await loadZipRepository(
              file,
              progress
            );

            if (hasPythonGraph(result) || (result.browserParsed && result.nodes.length)) {
              return result;
            }

            progress(
              "No Python symbols found. Using local parser..."
            );

          } catch (err) {
            progress(
              `Backend unavailable or rejected upload: ${err.message}. Using local parser...`
            );
          }
        }

        // Preserve local file/folder and multi-language parsing

        return mergeBackendOrLocalGraph(
          input,
          undefined,
          progress
        );
      }),
    [ingest]
  );

  // GitHub repository ingestion

  const ingestGitHubRepo = useCallback(
    (url) =>
      ingest(async (progress) => {

        try {
          const result = await loadGitRepository(
            url,
            progress
          );

          if (hasPythonGraph(result) || (result.browserParsed && result.nodes.length)) {
            return result;
          }

          progress(
            "No Python symbols found. Using local parser..."
          );

        } catch (err) {
          progress(
            `Backend request failed: ${err.message}. Using local parser...`
          );
        }

        // Preserve Linisha's GitHub ingestion

        return fetchRepo(
          url,
          undefined,
          progress
        );
      }),
    [ingest]
  );

  // Load existing sample projects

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
        activeLine: activeLine || 1,
        selectedNodeId
      });

      onNavigate?.("Studio");
    },
    [onNavigate]
  );

  const openRepository = useCallback(id => ingest(progress => getRepositoryGraph(id, progress)), [ingest]);
  const analyzeLocal = useCallback(path => ingest(async progress => {
    const result = await loadLocalRepository(path);
    return getRepositoryGraph(result.repo_id, progress);
  }), [ingest]);

  const pending = useRef(new Map());
  const ensureSource = useCallback(async file => {
    const id = graphData.repo_id;
    if (!id || !file || !Object.hasOwn(graphData.files, file) || typeof graphData.files[file] === "string")
      return graphData.files[file];
    const key = JSON.stringify([id, file]);
    if (!pending.current.has(key)) {
      const request = fetchRepositoryFile(id, file).then(({content}) => {
        if (typeof content !== "string") throw Error("Missing file content");
        setGraphData(previous => previous.repo_id !== id ? previous : {
          ...previous,
          files: {...previous.files, [file]:content},
          sourceFiles: {...previous.sourceFiles, [file]:content}
        });
        return content;
      }).catch(() => undefined).finally(() => pending.current.delete(key));
      pending.current.set(key, request);
    }
    return pending.current.get(key);
  }, [graphData]);

  // Shared application context

  const value = {

    // Linisha's frontend interface

    graphData,
    setGraphData,
    history, storageWarning,
    ...location,

    checkBackendHealth, listRepositories, loadLocalRepository: analyzeLocal,
    deleteRepository, openRepository, ensureSource,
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

    // Backend repository information

    repoId: graph.repo_id,

    analysisEngine: graph.repository?.isMock
      ? "sample"
      : graph.repo_id
        ? "backend"
        : "local",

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
