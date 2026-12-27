import { apiFetch } from "../../lib/api";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  NetworkIcon,
  PackageIcon,
  RefreshCwIcon,
  SearchIcon,
} from "lucide-react";
import { Link, useParams } from "react-router";
import { formatDatabaseTimestamp } from "@/src/lib/format-database-timestamp";
import { DashboardShell } from "@/components/dashboard-shell";
import { InfiniteTableViewport } from "@/components/infinite-table-viewport";
import { ApplicationGraph } from "./application-graph";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type Sbom = {
  id: string;
  agent_id: string;
  scan_target: string;
  status: string;
  received_at: string;
  processed_at: string | null;
  content_hash: string;
  content: unknown;
  scan_id?: string;
};

type Package = {
  id: string;
  name: string;
  version: string;
  type: string;
};

type Result = {
  id: string;
  refresh: number;
  sbom: Sbom | null;
  error: string | null;
};

function getPackages(content: unknown): Package[] {
  if (!content || typeof content !== "object" || !("artifacts" in content))
    return [];
  const artifacts = content.artifacts;
  if (!Array.isArray(artifacts)) return [];
  return artifacts
    .filter(
      (item): item is Record<string, unknown> =>
        item !== null && typeof item === "object",
    )
    .map((item, index) => ({
      id: typeof item.id === "string" ? item.id : String(index),
      name: typeof item.name === "string" ? item.name : "Unnamed package",
      version: typeof item.version === "string" ? item.version : "—",
      type: typeof item.type === "string" ? item.type : "—",
    }));
}

export default function SbomDetailPage() {
  const { sbomId = "" } = useParams<{ sbomId: string }>();
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [query, setQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(20);
  const [selection, setSelection] = useState<{
    sbomId: string;
    packageId: string;
  } | null>(null);
  const graphRef = useRef<HTMLDivElement>(null);
  const selectedPackageId =
    selection?.sbomId === sbomId ? selection.packageId : null;
  const loading = result?.id !== sbomId || result?.refresh !== refresh;
  const sbom = loading ? null : result?.sbom;
  const packages = getPackages(sbom?.content);
  const filteredPackages = packages.filter((item) =>
    `${item.name} ${item.version} ${item.type}`
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const visiblePackages = filteredPackages.slice(0, visibleCount);
  const selectedPackage = packages.find(
    (item) => item.id === selectedPackageId,
  );

  function viewGraph(id: string) {
    if (selectedPackageId === id) {
      graphRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      setSelection({ sbomId, packageId: id });
    }
  }

  useEffect(() => {
    if (selectedPackageId)
      graphRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [selectedPackageId]);

  useEffect(() => {
    const controller = new AbortController();
    apiFetch(`/api/sboms/${encodeURIComponent(sbomId)}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok)
          throw new Error(
            response.status === 404
              ? "SBOM not found."
              : `Request failed (${response.status})`,
          );
        const data: unknown = await response.json();
        if (
          !data ||
          typeof data !== "object" ||
          !("id" in data) ||
          data.id !== sbomId
        )
          throw new Error("Unexpected API response");
        return data as Sbom;
      })
      .then((sbom) => setResult({ id: sbomId, refresh, sbom, error: null }))
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setResult({
            id: sbomId,
            refresh,
            sbom: null,
            error:
              error instanceof Error ? error.message : "Unable to load SBOM",
          });
      });
    return () => controller.abort();
  }, [sbomId, refresh]);

  return (
    <DashboardShell title="SBOM details">
      <div className="flex min-w-0 max-w-full flex-1 flex-col gap-6 p-4 md:p-6">
        <div className="flex shrink-0 flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <Link
              to="/sboms"
              className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <ArrowLeftIcon className="size-4" /> Back to SBOMs
            </Link>
            <h2
              className="truncate text-2xl font-semibold tracking-tight"
              title="Software Bill of Materials"
            >
              {loading ? "Loading SBOM…" : "Software Bill of Materials"}
            </h2>
          </div>
          <Button
            variant="outline"
            onClick={() => setRefresh((value) => value + 1)}
            disabled={loading}
          >
            <RefreshCwIcon className="size-4" /> Refresh
          </Button>
        </div>

        {loading ? (
          <div className="grid gap-4">
            <Skeleton className="h-56 w-full rounded-xl" />
            <Skeleton className="h-72 w-full rounded-xl" />
          </div>
        ) : result?.error ? (
          <Card>
            <CardContent className="py-6">
              <div role="alert" className="space-y-3">
                <p className="font-medium text-destructive">
                  Could not load this SBOM
                </p>
                <p className="text-sm text-muted-foreground">{result.error}</p>
                <Button
                  variant="outline"
                  onClick={() => setRefresh((value) => value + 1)}
                >
                  Try again
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : sbom ? (
          <>
            <Card className="min-w-0 shrink-0">
              <CardHeader className="flex flex-row items-center justify-between gap-3">
                <div>
                  <CardTitle>Overview</CardTitle>
                  <CardDescription>
                    Details recorded by the platform.
                  </CardDescription>
                </div>
                <Badge
                  variant={
                    sbom.status === "failed"
                      ? "destructive"
                      : sbom.status === "completed"
                        ? "secondary"
                        : "outline"
                  }
                >
                  {sbom.status}
                </Badge>
              </CardHeader>
              <CardContent className="space-y-5">
                <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2 xl:grid-cols-3">
                  {[
                    ["Agent ID", sbom.agent_id],
                    ["Scan target", sbom.scan_target],
                    ["Received", formatDatabaseTimestamp(sbom.received_at)],
                    ["Processed", formatDatabaseTimestamp(sbom.processed_at)],
                    ["SBOM ID", sbom.id],
                    ["Content hash", sbom.content_hash],
                  ].map(([label, value]) => (
                    <div key={label} className="min-w-0">
                      <dt className="text-xs font-medium text-muted-foreground">
                        {label}
                      </dt>
                      <dd className="mt-1 break-all text-sm font-medium">
                        {value || "—"}
                      </dd>
                    </div>
                  ))}
                </dl>
                <Link
                  to={`/agents/${encodeURIComponent(sbom.agent_id)}`}
                  className={buttonVariants({ variant: "outline" })}
                >
                  View agent <ArrowRightIcon className="size-4" />
                </Link>
                {sbom.scan_id ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <Link
                      to={`/scans/${encodeURIComponent(sbom.scan_id)}`}
                      className={buttonVariants({ variant: "outline" })}
                    >
                      View associated scan <ArrowRightIcon className="size-4" />
                    </Link>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No scan is associated with this SBOM yet.
                  </p>
                )}
              </CardContent>
            </Card>

            <Card className="flex h-[30rem] min-h-0 min-w-0 max-w-full flex-col">
              <CardHeader className="gap-4 sm:flex sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <PackageIcon className="size-4" /> Packages
                  </CardTitle>
                  <CardDescription>
                    {packages.length} package{packages.length === 1 ? "" : "s"}{" "}
                    in this SBOM. Select a package to view its dependency graph.
                  </CardDescription>
                </div>
                <div className="relative w-full sm:max-w-xs">
                  <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    aria-label="Filter packages"
                    placeholder="Filter packages…"
                    value={query}
                    onChange={(event) => {
                      setQuery(event.target.value);
                      setVisibleCount(20);
                    }}
                    className="h-9 pl-9"
                  />
                </div>
              </CardHeader>
              <CardContent className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
                <InfiniteTableViewport
                  key={`${sbomId}:${query}`}
                  label="Packages"
                  itemCount={visiblePackages.length}
                  hasMore={visibleCount < filteredPackages.length}
                  loading={false}
                  onLoadMore={() =>
                    setVisibleCount((value) =>
                      Math.min(filteredPackages.length, value + 20),
                    )
                  }
                >
                  <Table className="min-w-[850px]">
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>Version</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead className="text-right">Graph</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {visiblePackages.length ? (
                        visiblePackages.map((item, index) => (
                          <TableRow
                            key={`${item.id}-${index}`}
                            data-state={
                              selectedPackageId === item.id
                                ? "selected"
                                : undefined
                            }
                          >
                            <TableCell className="font-medium">
                              <span
                                className="block max-w-80 truncate"
                                title={item.name}
                              >
                                {item.name}
                              </span>
                            </TableCell>
                            <TableCell>{item.version}</TableCell>
                            <TableCell>{item.type}</TableCell>
                            <TableCell className="text-right">
                              <Button
                                variant={
                                  selectedPackageId === item.id
                                    ? "secondary"
                                    : "outline"
                                }
                                size="sm"
                                aria-label={`View dependency graph for ${item.name}`}
                                aria-pressed={selectedPackageId === item.id}
                                onClick={() => viewGraph(item.id)}
                              >
                                <NetworkIcon className="size-4" /> View graph
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell
                            colSpan={4}
                            className="h-28 text-center text-muted-foreground"
                          >
                            {query
                              ? "No packages match this filter."
                              : "No package data is available in this SBOM."}
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </InfiniteTableViewport>
                <div className="shrink-0 text-sm text-muted-foreground">
                  <span role="status">
                    Showing {visiblePackages.length} of{" "}
                    {filteredPackages.length} packages
                  </span>
                </div>
              </CardContent>
            </Card>
            <div ref={graphRef} className="scroll-mt-6">
              {selectedPackage && (
                <ApplicationGraph
                  key={`${sbom.id}:${selectedPackage.id}`}
                  content={sbom.content}
                  packageId={selectedPackage.id}
                  packageName={selectedPackage.name}
                />
              )}
            </div>
          </>
        ) : null}
      </div>
    </DashboardShell>
  );
}
