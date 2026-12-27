import { apiFetch } from "../../lib/api";
import { useEffect, useState } from "react";
import { ArrowLeftIcon, RefreshCwIcon, SearchIcon } from "lucide-react";
import { Link, useParams } from "react-router";
import { formatDatabaseTimestamp } from "@/src/lib/format-database-timestamp";
import { DashboardShell } from "@/components/dashboard-shell";
import { InfiniteTableViewport } from "@/components/infinite-table-viewport";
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
import { ScanAgentLink } from "./agent-link";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type Scan = {
  id: string;
  sbom_id: string;
  package_count: number;
  vulnerability_count: number;
  scanned_at: string;
  content: unknown;
};

type Match = {
  id: string;
  severity: string;
  packageName: string;
  version: string;
  fix: string;
};
type Result = {
  id: string;
  refresh: number;
  scan: Scan | null;
  error: string | null;
};

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function property(
  value: Record<string, unknown>,
  upper: string,
  lower: string,
) {
  return value[upper] ?? value[lower];
}

function stringProperty(
  value: Record<string, unknown>,
  upper: string,
  lower: string,
) {
  const result = property(value, upper, lower);
  return typeof result === "string" ? result : "";
}

function matchesFrom(content: unknown): Match[] {
  if (!Array.isArray(content)) return [];
  return content.map((value) => {
    const match = record(value);
    const vulnerability = record(
      property(match, "Vulnerability", "vulnerability"),
    );
    const pkg = record(property(match, "Package", "package"));
    const metadata = record(property(vulnerability, "Metadata", "metadata"));
    const fix = record(property(vulnerability, "Fix", "fix"));
    return {
      id: stringProperty(vulnerability, "ID", "id") || "Unknown",
      severity: stringProperty(metadata, "Severity", "severity") || "—",
      packageName: stringProperty(pkg, "Name", "name") || "Unknown",
      version: stringProperty(pkg, "Version", "version") || "—",
      fix: stringProperty(fix, "State", "state") || "—",
    };
  });
}

export default function ScanDetailPage() {
  const { scanId = "" } = useParams<{ scanId: string }>();
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [query, setQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(20);
  const loading = result?.id !== scanId || result?.refresh !== refresh;
  const scan = loading ? null : result?.scan;
  const matches = matchesFrom(scan?.content);
  const filtered = matches.filter((item) =>
    `${item.id} ${item.packageName} ${item.version} ${item.severity}`
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const visible = filtered.slice(0, visibleCount);

  useEffect(() => {
    const controller = new AbortController();
    apiFetch(`/api/scans/${encodeURIComponent(scanId)}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok)
          throw new Error(
            response.status === 404
              ? "Scan not found."
              : `Request failed (${response.status})`,
          );
        const data: unknown = await response.json();
        if (
          !data ||
          typeof data !== "object" ||
          !("id" in data) ||
          data.id !== scanId
        )
          throw new Error("Unexpected API response");
        return data as Scan;
      })
      .then((scan) => setResult({ id: scanId, refresh, scan, error: null }))
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setResult({
            id: scanId,
            refresh,
            scan: null,
            error:
              error instanceof Error ? error.message : "Unable to load scan",
          });
      });
    return () => controller.abort();
  }, [scanId, refresh]);

  return (
    <DashboardShell title="Scan details">
      <div className="flex min-w-0 max-w-full flex-1 flex-col gap-6 p-4 md:p-6">
        <div className="flex shrink-0 flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <Link
              to="/scans"
              className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <ArrowLeftIcon className="size-4" /> Back to Scans
            </Link>
            <h2 className="text-2xl font-semibold tracking-tight">
              Scan details
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Packages and vulnerability matches found in this scan.
            </p>
          </div>
          <Button
            variant="outline"
            disabled={loading}
            onClick={() => setRefresh((value) => value + 1)}
          >
            <RefreshCwIcon className="size-4" /> Refresh
          </Button>
        </div>
        {loading ? (
          <div className="grid gap-4">
            <Skeleton className="h-52 w-full rounded-xl" />
            <Skeleton className="h-72 w-full rounded-xl" />
          </div>
        ) : result?.error ? (
          <Card>
            <CardContent className="py-6">
              <div role="alert" className="space-y-3">
                <p className="font-medium text-destructive">
                  Could not load this scan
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
        ) : scan ? (
          <>
            <Card className="min-w-0 shrink-0">
              <CardHeader>
                <CardTitle>Overview</CardTitle>
                <CardDescription>
                  Details recorded by the platform.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="rounded-lg border p-4">
                    <p className="text-xs text-muted-foreground">Packages</p>
                    <p className="mt-2 text-2xl font-semibold tabular-nums">
                      {scan.package_count.toLocaleString()}
                    </p>
                  </div>
                  <div className="rounded-lg border p-4">
                    <p className="text-xs text-muted-foreground">
                      Vulnerabilities
                    </p>
                    <p className="mt-2 text-2xl font-semibold tabular-nums">
                      {scan.vulnerability_count.toLocaleString()}
                    </p>
                  </div>
                  <div className="rounded-lg border p-4">
                    <p className="text-xs text-muted-foreground">Scanned</p>
                    <p className="mt-2 text-sm font-medium">
                      {formatDatabaseTimestamp(scan.scanned_at)}
                    </p>
                  </div>
                </div>
                <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
                  <div className="min-w-0">
                    <dt className="text-xs font-medium text-muted-foreground">
                      Scan ID
                    </dt>
                    <dd className="mt-1 break-all font-mono text-sm">
                      {scan.id}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs font-medium text-muted-foreground">
                      SBOM ID
                    </dt>
                    <dd className="mt-1 break-all font-mono text-sm">
                      {scan.sbom_id}
                    </dd>
                  </div>
                </dl>
                <Link
                  to={`/sboms/${encodeURIComponent(scan.sbom_id)}`}
                  className={buttonVariants({ variant: "outline" })}
                >
                  View source SBOM
                </Link>
                <ScanAgentLink key={scan.sbom_id} sbomId={scan.sbom_id} />
              </CardContent>
            </Card>
            <Card className="flex h-[30rem] min-h-0 min-w-0 max-w-full flex-col">
              <CardHeader className="gap-4 sm:flex sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle>Vulnerability matches</CardTitle>
                  <CardDescription>
                    {matches.length} match{matches.length === 1 ? "" : "es"}{" "}
                    recorded in this scan.
                  </CardDescription>
                </div>
                <div className="relative w-full sm:max-w-xs">
                  <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    aria-label="Filter vulnerability matches"
                    placeholder="Filter matches…"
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
                  key={`${scanId}:${query}`}
                  label="Vulnerability matches"
                  itemCount={visible.length}
                  hasMore={visibleCount < filtered.length}
                  loading={false}
                  onLoadMore={() =>
                    setVisibleCount((value) =>
                      Math.min(filtered.length, value + 20),
                    )
                  }
                >
                  <Table className="min-w-[780px]">
                    <TableHeader>
                      <TableRow>
                        <TableHead>Vulnerability</TableHead>
                        <TableHead>Severity</TableHead>
                        <TableHead>Package</TableHead>
                        <TableHead>Version</TableHead>
                        <TableHead>Fix state</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {visible.length ? (
                        visible.map((item, index) => (
                          <TableRow
                            key={`${item.id}-${item.packageName}-${index}`}
                          >
                            <TableCell className="font-medium">
                              {item.id}
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant={
                                  item.severity.toLowerCase() === "critical" ||
                                  item.severity.toLowerCase() === "high"
                                    ? "destructive"
                                    : "outline"
                                }
                              >
                                {item.severity}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <span
                                className="block max-w-48 truncate"
                                title={item.packageName}
                              >
                                {item.packageName}
                              </span>
                            </TableCell>
                            <TableCell>{item.version}</TableCell>
                            <TableCell>{item.fix}</TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell
                            colSpan={5}
                            className="h-28 text-center text-muted-foreground"
                          >
                            {query
                              ? "No matches fit this filter."
                              : "No vulnerability matches found."}
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </InfiniteTableViewport>
                <div className="shrink-0 text-sm text-muted-foreground">
                  <span role="status">
                    Showing {visible.length} of {filtered.length} matches
                  </span>
                </div>
              </CardContent>
            </Card>
          </>
        ) : null}
      </div>
    </DashboardShell>
  );
}
