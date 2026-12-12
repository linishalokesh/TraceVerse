// TRACEVERSE - REPOSITORY EXECUTION SIMULATION ENGINE

// Identify executable call relationships

function isCallEdge(edge) {
  const type =
    edge.originalType ||
    edge.type ||
    edge.kind;

  return (
    !edge.uncertain &&
    ["call", "calls"].includes(type)
  );
}

// Identify authentication-related symbols

function isAuthNode(node) {
  const text = [
    node.id,
    node.label,
    node.name,
    node.qualname
  ].filter(Boolean).join(" ").toLowerCase();

  return /auth|login|credential|permission|verify_token/.test(text);
}

// Identify payment-related symbols

function isPaymentNode(node) {
  const text = [
    node.id,
    node.label,
    node.name,
    node.qualname
  ].filter(Boolean).join(" ").toLowerCase();

  return /payment|charge_card|pay_card|checkout|billing/.test(text);
}

// Generate simulated execution trace

export function generateExecutionTrace(
  graph,
  startId,
  scenario = "success"
) {
  if (!graph?.nodes || !graph?.edges) {
    return [];
  }

  const events = [];
  const visited = new Set();
  const active = new Set();

  const nodeMap = new Map(
    graph.nodes.map((node) => [node.id, node])
  );

  const adjacency = new Map();

  let sequence = 0;

  // Build executable call graph

  graph.edges
    .filter(isCallEdge)
    .forEach((edge) => {
      if (!adjacency.has(edge.source)) {
        adjacency.set(edge.source, []);
      }

      adjacency.get(edge.source).push(edge);
    });

  // Arrange calls in source-code order

  adjacency.forEach((edges) => {
    edges.sort(
      (a, b) =>
        (a.line ?? Infinity) -
        (b.line ?? Infinity)
    );
  });

  function addEvent(
    type,
    nodeId,
    message,
    extra = {}
  ) {
    const node = nodeMap.get(nodeId);

    events.push({
      id: `event-${sequence}`,
      sequence: sequence++,

      type,
      nodeId,

      nodeLabel:
        node?.label ||
        node?.name ||
        nodeId,

      file: node?.file || null,

      line: node?.start_line ?? null,

      message,

      ...extra
    });
  }

  function execute(nodeId, depth = 0) {
    const node = nodeMap.get(nodeId);

    if (!node) return true;

    const label =
      node.label ||
      node.name ||
      node.id;

    // Prevent infinite recursion

    if (active.has(nodeId)) {
      addEvent(
        "cycle",
        nodeId,
        `Recursive call detected: ${label}`,
        { depth }
      );

      return true;
    }

    // Prevent excessive repeated traversal

    if (visited.has(nodeId)) {
      addEvent(
        "reuse",
        nodeId,
        `Previously explored symbol: ${label}`,
        { depth }
      );

      return true;
    }

    visited.add(nodeId);
    active.add(nodeId);

    addEvent(
      "enter",
      nodeId,
      `Entering ${label}`,
      { depth }
    );

    addEvent(
      "execute",
      nodeId,
      `Exploring ${label} in ${node.file || "repository"}`,
      { depth }
    );

    // Simulated authentication failure

    if (
      scenario === "auth-failure" &&
      isAuthNode(node)
    ) {
      addEvent(
        "condition",
        nodeId,
        "Simulated authentication rejection",
        {
          depth,
          condition: false,
          simulated: true
        }
      );

      addEvent(
        "error",
        nodeId,
        "Simulated unauthorized access",
        { depth }
      );

      active.delete(nodeId);

      return false;
    }

    // Simulated payment failure

    if (
      scenario === "payment-failure" &&
      isPaymentNode(node)
    ) {
      addEvent(
        "error",
        nodeId,
        "Simulated payment processing failure",
        { depth }
      );

      active.delete(nodeId);

      return false;
    }

    // Generic simulated failure at entry point

    if (
      scenario === "failure" &&
      nodeId === startId
    ) {
      addEvent(
        "error",
        nodeId,
        `Simulated failure in ${label}`,
        { depth }
      );

      active.delete(nodeId);

      return false;
    }

    // Read actual AST control-flow information

    const branches = Array.isArray(node.branches)
      ? node.branches
      : [];

    const dependencies =
      adjacency.get(nodeId) || [];

    // Combine branches and calls in source order

    const operations = [
      ...branches.map((branch) => ({
        operation: "branch",
        line: branch.line,
        data: branch
      })),

      ...dependencies.map((edge) => ({
        operation: "call",
        line: edge.line,
        data: edge
      }))
    ].sort(
      (a, b) =>
        (a.line ?? Infinity) -
        (b.line ?? Infinity)
    );

    for (const operation of operations) {

      // Display real control-flow points

      if (operation.operation === "branch") {
        const branch = operation.data;

        const conditionText =
          branch.condition ||
          branch.type;

        addEvent(
          "condition",
          nodeId,
          `Control flow: ${branch.type} — ${conditionText}`,
          {
            depth,
            line: branch.line,
            endLine: branch.end_line,

            branchType: branch.type,

            conditionText,

            condition: null,

            simulated: true
          }
        );

        continue;
      }

      // Follow verified function calls

      const edge = operation.data;

      const target = nodeMap.get(edge.target);

      if (!target) continue;

      const targetLabel =
        target.label ||
        target.name ||
        target.id;

      addEvent(
        "call",
        nodeId,
        `${label} → ${targetLabel}`,
        {
          depth,

          line:
            edge.line ??
            node.start_line ??
            null,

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
          `Simulated failure propagated to ${label}`,
          {
            depth,
            line: edge.line ?? null
          }
        );

        active.delete(nodeId);

        return false;
      }

      addEvent(
        "return",
        nodeId,
        `Returned from ${targetLabel}`,
        {
          depth,

          line: edge.line ?? null,

          targetId: target.id
        }
      );
    }

    addEvent(
      "complete",
      nodeId,
      `${label} exploration completed`,
      {
        depth,

        line:
          node.end_line ??
          node.start_line ??
          null
      }
    );

    active.delete(nodeId);

    return true;
  }

  // Validate entry point

  const startNode = nodeMap.get(startId);

  if (!startNode) return [];

  addEvent(
    "start",
    startId,
    "Static execution simulation started"
  );

  const success = execute(startId);

  addEvent(
    "finish",
    startId,

    success
      ? "Simulation completed successfully"
      : "Simulation terminated with errors",

    {
      success,
      simulated: true
    }
  );

  return events;
}


// Calculate current execution state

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

    if (
      event.type === "call" &&
      event.edgeId
    ) {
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
  const finishEvent = events.find(
    (event) => event.type === "finish"
  );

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

    maxDepth: events.reduce(
      (maximum, event) =>
        Math.max(maximum, event.depth || 0),
      0
    ),

    success: finishEvent?.success ?? null
  };
}