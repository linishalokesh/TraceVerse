import mockGraph from "../data/mockGraph.json";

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
  return apiRequest("/api/health");
}

// Load sample repository

export function getMockGraph() {
  return normalizeGraph(mockGraph);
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

  const { sourceFiles, warnings } =
    await fetchSourceFiles(
      repoId,
      rawGraph.files || [],
      onProgress
    );

  onProgress?.("Preparing visualization data...");

  return normalizeGraph({
    ...rawGraph,

    sourceFiles,

    warnings: [
      ...(rawGraph.warnings || []),
      ...warnings
    ],

    repository: {
      name: rawGraph.repo_name,
      language: "Python",
      isMock: false
    }
  });
}

// Complete GitHub repository ingestion workflow

export async function loadGitRepository(
  url,
  onProgress
) {
  onProgress?.("Cloning and analyzing repository...");

  const result = await ingestGitRepository(url);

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