import mockGraph from "../data/mockGraph.json";

import {
  normalizeGraph
} from "../utils/graphAdapter.js";

// Backend configuration

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:8000";

// Load sample repository

export function getMockGraph() {
  return normalizeGraph(mockGraph);
}

// Fetch actual repository graph

export async function fetchRepositoryGraph(
  endpoint,
  options = {}
) {
  if (!endpoint) {
    throw new Error(
      "Repository graph endpoint is not configured"
    );
  }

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
    throw new Error(
      `Graph request failed: ${response.status}`
    );
  }

  const data = await response.json();

  return normalizeGraph(data.graph ?? data);
}