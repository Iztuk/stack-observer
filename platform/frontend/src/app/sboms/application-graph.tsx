import { useMemo } from "react";
import dagre from "@dagrejs/dagre";
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  MarkerType,
  Position,
  type Edge,
  type Node,
} from "@xyflow/react";
import "@xyflow/react/style.css";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type GraphPackage = { id: string; name: string; version: string };
type Relationship = { dependent: string; dependency: string };

const NODE_WIDTH = 204;
const NODE_HEIGHT = 62;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function field(value: Record<string, unknown>, key: string) {
  return typeof value[key] === "string" ? (value[key] as string) : "";
}

function shortLabel(value: string) {
  return value.length > 42 ? value.slice(0, 41) + "…" : value;
}

function reachable(start: string, links: Map<string, string[]>) {
  const visited = new Set<string>();
  const pending = [start];
  while (pending.length) {
    const id = pending.pop()!;
    if (visited.has(id)) continue;
    visited.add(id);
    pending.push(...(links.get(id) ?? []));
  }
  return visited;
}

function buildGraph(content: unknown, packageId: string, packageName: string) {
  const document = isRecord(content) ? content : {};
  const artifacts = Array.isArray(document.artifacts) ? document.artifacts : [];
  const packages = new Map<string, GraphPackage>();
  artifacts.filter(isRecord).forEach((item, index) => {
    const id = field(item, "id") || String(index);
    packages.set(id, {
      id,
      name: field(item, "name") || "Unnamed package",
      version: field(item, "version"),
    });
  });
  if (!packages.has(packageId))
    packages.set(packageId, { id: packageId, name: packageName, version: "" });

  // Syft's dependency-of record identifies the dependency as parent and dependent as child.
  const rawRelationships = Array.isArray(document.artifactRelationships)
    ? document.artifactRelationships
    : [];
  const relationships: Relationship[] = rawRelationships
    .filter(isRecord)
    .filter((item) => field(item, "type") === "dependency-of")
    .map((item) => ({
      dependent: field(item, "child"),
      dependency: field(item, "parent"),
    }))
    .filter(
      (item) =>
        item.dependent !== item.dependency &&
        packages.has(item.dependent) &&
        packages.has(item.dependency),
    );
  const uniqueRelationships = [
    ...new Map(
      relationships.map((item) => [
        JSON.stringify([item.dependent, item.dependency]),
        item,
      ]),
    ).values(),
  ];

  const dependencies = new Map<string, string[]>();
  const dependents = new Map<string, string[]>();
  for (const item of uniqueRelationships) {
    dependencies.set(item.dependent, [
      ...(dependencies.get(item.dependent) ?? []),
      item.dependency,
    ]);
    dependents.set(item.dependency, [
      ...(dependents.get(item.dependency) ?? []),
      item.dependent,
    ]);
  }
  const upstream = reachable(packageId, dependents);
  const downstream = reachable(packageId, dependencies);
  const visible = new Set([...upstream, ...downstream]);
  const visibleRelationships = uniqueRelationships.filter(
    (item) => visible.has(item.dependent) && visible.has(item.dependency),
  );

  const nodes: Node[] = [...visible].map((id) => {
    const item = packages.get(id)!;
    const selected = id === packageId;
    const relation = selected
      ? "Selected package"
      : upstream.has(id) && downstream.has(id)
        ? "Upstream and downstream"
        : upstream.has(id)
          ? "Upstream dependent"
          : "Downstream dependency";
    return {
      id,
      data: {
        label: shortLabel(
          item.name + (item.version ? " · " + item.version : ""),
        ),
      },
      position: { x: 0, y: 0 },
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
      style: {
        width: NODE_WIDTH,
        minHeight: NODE_HEIGHT,
        borderRadius: 12,
        border: selected
          ? "3px solid var(--graph-selected-border)"
          : "1.5px solid var(--graph-edge)",
        background: selected
          ? "var(--graph-selected-bg)"
          : "var(--graph-canvas)",
        color: selected
          ? "var(--graph-selected-foreground)"
          : "var(--graph-edge)",
        boxShadow: selected
          ? "0 0 0 4px var(--graph-selected-ring)"
          : undefined,
        fontWeight: selected ? 700 : 400,
        overflowWrap: "anywhere" as const,
      },
      ariaLabel: relation + ": " + item.name,
    };
  });
  const edges: Edge[] = visibleRelationships.map((item) => ({
    id: JSON.stringify([item.dependent, item.dependency]),
    source: item.dependent,
    target: item.dependency,
    type: "smoothstep",
    markerEnd: { type: MarkerType.ArrowClosed },
    style: { stroke: "var(--graph-edge)", strokeWidth: 2.75 },
    ariaLabel: "Depends on",
  }));

  const layout = new dagre.graphlib.Graph().setDefaultEdgeLabel(() => ({}));
  layout.setGraph({
    rankdir: "LR",
    ranksep: 88,
    nodesep: 24,
    marginx: 24,
    marginy: 24,
  });
  for (const node of nodes)
    layout.setNode(node.id, { width: NODE_WIDTH, height: NODE_HEIGHT });
  for (const edge of edges) layout.setEdge(edge.source, edge.target);
  dagre.layout(layout);
  for (const node of nodes) {
    const position = layout.node(node.id);
    node.position = {
      x: position.x - NODE_WIDTH / 2,
      y: position.y - NODE_HEIGHT / 2,
    };
  }

  return {
    nodes,
    edges,
    upstreamCount: upstream.size - 1,
    downstreamCount: downstream.size - 1,
  };
}

export function ApplicationGraph({
  content,
  packageId,
  packageName,
}: {
  content: unknown;
  packageId: string;
  packageName: string;
}) {
  const graph = useMemo(
    () => buildGraph(content, packageId, packageName),
    [content, packageId, packageName],
  );

  return (
    <Card className="min-w-0 max-w-full">
      <CardHeader>
        <CardTitle className="break-all">
          Dependencies for {packageName}
        </CardTitle>
        <CardDescription>
          {graph.upstreamCount} upstream dependent
          {graph.upstreamCount === 1 ? "" : "s"} · {graph.downstreamCount}{" "}
          downstream dependenc{graph.downstreamCount === 1 ? "y" : "ies"}
        </CardDescription>
      </CardHeader>
      <CardContent className="min-w-0 space-y-3">
        <div
          className="sbom-graph h-[520px] min-w-0 max-w-full overflow-hidden rounded-lg border"
          aria-label={"Dependency graph for " + packageName}
        >
          <ReactFlow
            nodes={graph.nodes}
            edges={graph.edges}
            style={{ backgroundColor: "var(--graph-canvas)" }}
            defaultMarkerColor={null}
            fitView
            fitViewOptions={{ padding: 0.2 }}
            minZoom={0.15}
            maxZoom={2}
            nodesDraggable={false}
            nodesConnectable={false}
          >
            <Background color="var(--graph-grid)" />
            <Controls showInteractive={false} />
            <MiniMap
              pannable
              zoomable
              nodeColor={(node) =>
                node.id === packageId
                  ? "var(--graph-selected-bg)"
                  : "var(--graph-edge)"
              }
            />
          </ReactFlow>
        </div>
        <p className="text-xs text-muted-foreground">
          Arrows point from a dependent package to the package it depends on.
          Upstream dependents appear to the left; downstream dependencies appear
          to the right.
          {graph.edges.length === 0 &&
            " No dependency relationships were recorded for this package."}
        </p>
      </CardContent>
    </Card>
  );
}
