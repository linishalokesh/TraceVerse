// TraceVerse Execution Simulation Engine

export function generateExecutionTrace(
  graph,
  startId,
  scenario = "success"
) {
  const events = [];
  const visited = new Set();
  const active = new Set();

  let sequence = 0;

  function addEvent(type, nodeId, message, extra = {}) {
    events.push({
      id: `event-${sequence}`,
      sequence: sequence++,
      type,
      nodeId,
      message,
      ...extra
    });
  }

  function execute(nodeId, depth = 0) {
    const node = graph.nodes.find(
      (item) => item.id === nodeId
    );

    if (!node) return true;

    if (active.has(nodeId)) {
      addEvent(
        "cycle",
        nodeId,
        `Circular dependency detected: ${node.label}`,
        { depth }
      );

      return true;
    }

    if (visited.has(nodeId)) {
      addEvent(
        "reuse",
        nodeId,
        `Reusing previously visited module: ${node.label}`,
        { depth }
      );

      return true;
    }

    visited.add(nodeId);
    active.add(nodeId);

    addEvent(
      "enter",
      nodeId,
      `Entering ${node.label}`,
      { depth }
    );

    addEvent(
      "execute",
      nodeId,
      `Executing ${node.file}`,
      { depth }
    );

    // Simulated authentication condition
    if (nodeId === "auth") {
      const authorized =
        scenario !== "auth-failure";

      addEvent(
        "condition",
        nodeId,
        authorized
          ? "Authentication successful"
          : "Authentication rejected",
        {
          depth,
          condition: authorized
        }
      );

      if (!authorized) {
        addEvent(
          "error",
          nodeId,
          "Unauthorized access — execution stopped",
          { depth }
        );

        active.delete(nodeId);
        return false;
      }
    }

    // Simulated payment failure
    if (
      nodeId === "payment" &&
      scenario === "payment-failure"
    ) {
      addEvent(
        "error",
        nodeId,
        "Payment processing failed",
        { depth }
      );

      active.delete(nodeId);
      return false;
    }

    const dependencies = graph.edges.filter(
      (edge) => edge.source === nodeId
    );

    for (const edge of dependencies) {
      const target = graph.nodes.find(
        (item) => item.id === edge.target
      );

      if (!target) continue;

      addEvent(
        "call",
        nodeId,
        `${node.label} → ${target.label}`,
        {
          depth,
          targetId: target.id,
          edgeId: edge.id
        }
      );

      const success = execute(
        target.id,
        depth + 1
      );

      if (!success) {
        addEvent(
          "error",
          nodeId,
          `Failure propagated to ${node.label}`,
          { depth }
        );

        active.delete(nodeId);
        return false;
      }

      addEvent(
        "return",
        nodeId,
        `Returned from ${target.label}`,
        {
          depth,
          targetId: target.id
        }
      );
    }

    addEvent(
      "complete",
      nodeId,
      `${node.label} completed successfully`,
      { depth }
    );

    active.delete(nodeId);

    return true;
  }

  const startNode = graph.nodes.find(
    (node) => node.id === startId
  );

  if (!startNode) return [];

  addEvent(
    "start",
    startId,
    "Execution simulation started"
  );

  const success = execute(startId);

  addEvent(
    "finish",
    startId,
    success
      ? "Execution completed successfully"
      : "Execution terminated with errors",
    {
      success
    }
  );

  return events;
}


// Calculate the current execution state
export function getExecutionState(
  events,
  currentStep
) {
  const completedNodes = new Set();
  const failedNodes = new Set();
  const visitedNodes = new Set();
  const traversedEdges = new Set();

  let activeNode = null;
  let activeEdge = null;

  const visibleEvents = events.slice(
    0,
    currentStep + 1
  );

  visibleEvents.forEach((event) => {
    if (event.type === "enter") {
      visitedNodes.add(event.nodeId);
    }

    if (event.type === "complete") {
      completedNodes.add(event.nodeId);
    }

    if (event.type === "error") {
      failedNodes.add(event.nodeId);
    }

    if (event.type === "call") {
      traversedEdges.add(event.edgeId);
    }
  });

  const currentEvent =
    visibleEvents[visibleEvents.length - 1];

  if (currentEvent) {
    activeNode =
      currentEvent.type === "finish"
        ? null
        : currentEvent.nodeId;

    if (currentEvent.type === "call") {
      activeEdge = currentEvent.edgeId;
    }
  }

  return {
    activeNode,
    activeEdge,
    completedNodes,
    failedNodes,
    visitedNodes,
    traversedEdges,
    currentEvent,
    visibleEvents
  };
}


// Calculate execution statistics
export function getExecutionMetrics(events) {
  return {
    totalEvents: events.length,

    modulesExecuted: new Set(
      events
        .filter((event) => event.type === "enter")
        .map((event) => event.nodeId)
    ).size,

    functionCalls: events.filter(
      (event) => event.type === "call"
    ).length,

    conditions: events.filter(
      (event) => event.type === "condition"
    ).length,

    errors: events.filter(
      (event) => event.type === "error"
    ).length,

    maxDepth: Math.max(
      0,
      ...events.map((event) => event.depth || 0)
    )
  };
}