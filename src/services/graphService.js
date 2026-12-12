import { parseProject, supportedPath } from "../utils/codeParser";
import { parseRepoUrl } from "../utils/githubIngest";

import {
  normalizeGraph
} from "../utils/graphAdapter.js";

// Backend configuration

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  import.meta.env.VITE_API_URL ||
  "http://localhost:8000"
).replace(/\/+$/, "");

// Common API request handler

async function apiRequest(endpoint, options = {}) {
  const response = await fetch(
    `${API_BASE_URL}${endpoint}`,
    {
      ...options,

      headers: {
        Accept: "application/json",
        ...options.headers
      }
    }
  );

  if (!response.ok) {
    const error = await response.json().catch(() => null);

    throw new Error(
      typeof error?.detail === "string"
        ? error.detail
        : `API request failed: ${response.status}`
    );
  }

  return response.json();
}

// Check backend availability

export async function checkBackendHealth() {
  return apiRequest("/api/health", {signal: AbortSignal.timeout(3000)});
}

export function listRepositories() {
  return apiRequest("/api/repos");
}

export function loadLocalRepository(path) {
  if (!path?.trim()) throw new Error("Enter a local folder path.");
  return apiRequest("/api/repos/local", {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify({path: path.trim()})
  });
}

export function deleteRepository(id) {
  return apiRequest("/api/repos/" + encodeURIComponent(id), {method: "DELETE"});
}

// Import GitHub repository

export async function ingestGitRepository(
  url,
  branch = null
) {
  if (!url?.trim()) {
    throw new Error("GitHub repository URL is required");
  }

  return apiRequest("/api/repos/git", {
    method: "POST",

    headers: {
      "Content-Type": "application/json"
    },

    body: JSON.stringify({
      url: url.trim(),
      branch
    })
  });
}

// Upload ZIP repository

export async function uploadRepository(file) {
  if (!file) {
    throw new Error("Repository ZIP file is required");
  }

  if (!file.name.toLowerCase().endsWith(".zip")) {
    throw new Error("Please upload a ZIP repository");
  }

  const formData = new FormData();

  formData.append("file", file);

  return apiRequest("/api/repos/upload", {
    method: "POST",
    body: formData
  });
}

// Fetch source code of a particular file

export async function fetchRepositoryFile(
  repoId,
  filePath
) {
  const params = new URLSearchParams({
    path: filePath
  });

  return apiRequest(
    `/api/repos/${encodeURIComponent(repoId)}/file?${params}`
  );
}

// Fetch source files for Monaco and AI modules

export async function fetchSourceFiles(
  repoId,
  files = [],
  onProgress
) {
  const sourceFiles = {};
  const warnings = [];

  const filePaths = [
    ...new Set(
      files
        .map((file) =>
          typeof file === "string"
            ? file
            : file.path
        )
        .filter(Boolean)
    )
  ];

  const batchSize = 8;

  for (
    let index = 0;
    index < filePaths.length;
    index += batchSize
  ) {
    const batch = filePaths.slice(
      index,
      index + batchSize
    );

    await Promise.all(
      batch.map(async (path) => {
        try {
          const result = await fetchRepositoryFile(
            repoId,
            path
          );

          if (typeof result.content === "string") {
            sourceFiles[path] = result.content;
          } else {
            warnings.push(
              `Source content unavailable: ${path}`
            );
          }
        } catch (error) {
          warnings.push(
            `Could not load ${path}: ${error.message}`
          );
        }
      })
    );

    onProgress?.(
      `Loading source files: ${Math.min(
        index + batchSize,
        filePaths.length
      )}/${filePaths.length}`
    );
  }

  return {
    sourceFiles,
    warnings
  };
}

// Fetch complete repository graph

export async function getRepositoryGraph(
  repoId,
  onProgress
) {
  if (!repoId) {
    throw new Error("Repository ID is required");
  }

  onProgress?.("Loading architecture graph...");

  const rawGraph = await apiRequest(
    `/api/repos/${encodeURIComponent(repoId)}/graph?level=full`
  );

  const paths = new Set((rawGraph.files || []).map(file => file.path ?? file));
  const priorities = new Map();
  for (const node of rawGraph.nodes) {
    if (!node.file || node.type === "package") continue;
    paths.add(node.file);
    const rank = node.tags?.includes("entrypoint") ? 3 : node.type === "module" ? 1 : 2;
    priorities.set(node.file, Math.max(rank, priorities.get(node.file) || 0));
  }
  const ordered = [...paths].sort((a,b) => (priorities.get(b)||0) - (priorities.get(a)||0));
  // A saved analysis can include file metadata without any backend symbols.
  // Parse supported sources from the saved snapshot rather than cloning HEAD again.
  const candidates = rawGraph.nodes.length ? [] : ordered.filter(supportedPath);
  const eager = candidates.length ? candidates.slice(0, 64)
    : ordered.length > 40 ? ordered.slice(0, 8) : ordered;
  const { sourceFiles, warnings } = await fetchSourceFiles(repoId, eager, onProgress);
  let parsed;
  if (candidates.length && Object.keys(sourceFiles).length) {
    onProgress?.("Parsing repository sources in the browser...");
    parsed = parseProject(rawGraph.repo_name || repoId, sourceFiles);
    if (candidates.length > eager.length)
      warnings.push("Partial graph: parsed the first 64 supported files. Other files open on demand.");
    warnings.push(...parsed.warnings);
  }

  onProgress?.("Preparing visualization data...");

  const graph = normalizeGraph({
    ...rawGraph,
    ...(parsed && {nodes:parsed.nodes, edges:parsed.edges, browserParsed:true}),
    sourcePaths: ordered,
    sourceFiles,

    warnings: [
      ...(rawGraph.warnings || []),
      ...warnings
    ],

    repository: {
      name: rawGraph.repo_name,
      language: parsed?.project.language || Object.keys(rawGraph.stats?.languages || {}).join(", ") || rawGraph.nodes[0]?.language || "Unknown",
      isMock: false
    }
  });
  // Keep unresolved calls for Studio just as direct browser imports do.
  return parsed ? {...graph, edges:parsed.edges} : graph;
}

// Complete GitHub repository ingestion workflow

export async function loadGitRepository(
  url,
  onProgress
) {
  onProgress?.("Cloning and analyzing repository...");

  const {owner, repo, ref} = parseRepoUrl(url);
  const result = await ingestGitRepository("https://github.com/" + owner + "/" + repo, ref === "HEAD" ? null : ref);

  return getRepositoryGraph(
    result.repo_id,
    onProgress
  );
}

// Complete ZIP repository ingestion workflow

export async function loadZipRepository(
  file,
  onProgress
) {
  onProgress?.("Uploading and analyzing repository...");

  const result = await uploadRepository(file);

  return getRepositoryGraph(
    result.repo_id,
    onProgress
  );
}

// Fetch repository entry points

export async function fetchEntryPoints(repoId) {
  return apiRequest(
    `/api/repos/${encodeURIComponent(repoId)}/entrypoints`
  );
}

// Fetch detailed node information

export async function fetchNodeDetails(
  repoId,
  nodeId
) {
  const params = new URLSearchParams({
    id: nodeId
  });

  return apiRequest(
    `/api/repos/${encodeURIComponent(repoId)}/node?${params}`
  );
}

// Locate symbol from source code position

export async function locateSymbol(
  repoId,
  filePath,
  line
) {
  const params = new URLSearchParams({
    path: filePath,
    line: String(line)
  });

  return apiRequest(
    `/api/repos/${encodeURIComponent(repoId)}/locate?${params}`
  );
}

// Search repository symbols

export async function searchSymbols(
  repoId,
  query
) {
  const params = new URLSearchParams({
    q: query
  });

  return apiRequest(
    `/api/repos/${encodeURIComponent(repoId)}/search?${params}`
  );
}

// Fetch dependency neighbourhood

export async function fetchSubgraph(
  repoId,
  nodeId,
  depth = 3,
  direction = "both"
) {
  const params = new URLSearchParams({
    id: nodeId,
    depth: String(depth),
    direction,
    edge_types: "calls"
  });

  return apiRequest(
    `/api/repos/${encodeURIComponent(repoId)}/subgraph?${params}`
  );
}

// Preserve existing frontend compatibility

export async function fetchRepositoryGraph(
  endpoint,
  options = {}
) {
  if (!endpoint) {
    throw new Error(
      "Repository graph endpoint is not configured"
    );
  }

  const data = await apiRequest(
    endpoint,
    options
  );

  return normalizeGraph(data.graph ?? data);
}