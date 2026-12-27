import { ArrowRightIcon, SearchIcon } from "lucide-react";
import { Link } from "react-router";
import { Cell, Pie, PieChart } from "recharts";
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
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDatabaseTimestamp } from "@/src/lib/format-database-timestamp";
import type { SeverityCounts } from "@/src/lib/vulnerability-severity";
import type { PackageFinding } from "./vulnerability-findings";

export type PackageRecord = {
  id: string;
  name: string;
  version: string;
  type: string;
  language: string;
  purl: string;
  first_seen: string;
  last_seen: string;
};

type SummaryCounts = {
  associatedSboms: number | null;
  vulnerabilities: number | null;
};

const summaryCards = [
  {
    key: "associatedSboms",
    title: "Associated SBOMs",
    description: "Historical SBOMs containing this package.",
  },
  {
    key: "vulnerabilities",
    title: "Vulnerabilities",
    description: "Distinct currently open vulnerabilities for this package.",
  },
] as const;

export function PackageSummaryCards({
  counts,
  vulnerabilitiesLoading = false,
}: {
  counts: SummaryCounts;
  vulnerabilitiesLoading?: boolean;
}) {
  return (
    <section aria-label="Package summary" className="grid gap-4 sm:grid-cols-2">
      {summaryCards.map(({ key, title, description }) => (
        <Card key={key} className="min-w-0">
          <CardHeader>
            <CardTitle className="text-sm font-medium">{title}</CardTitle>
          </CardHeader>
          <CardContent>
            <p
              className={
                counts[key] === null
                  ? "text-lg font-medium text-muted-foreground"
                  : "text-3xl font-semibold tabular-nums"
              }
            >
              {key === "vulnerabilities" && vulnerabilitiesLoading
                ? "Loading…"
                : counts[key] === null
                  ? "Unavailable"
                  : counts[key].toLocaleString()}
            </p>
            <p className="mt-2 text-xs text-muted-foreground">{description}</p>
          </CardContent>
        </Card>
      ))}
    </section>
  );
}

export function PackageInformationCard({ record }: { record: PackageRecord }) {
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>Package information</CardTitle>
        <CardDescription>
          Catalog identity and detection history.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2 xl:grid-cols-3">
          <div className="min-w-0">
            <dt className="text-xs font-medium text-muted-foreground">Name</dt>
            <dd className="mt-1 break-all text-sm font-medium">
              {record.name}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs font-medium text-muted-foreground">
              Version
            </dt>
            <dd className="mt-1 break-all text-sm">{record.version || "—"}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs font-medium text-muted-foreground">Type</dt>
            <dd className="mt-1 break-all text-sm">{record.type || "—"}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs font-medium text-muted-foreground">
              Language
            </dt>
            <dd className="mt-1 break-all text-sm">{record.language || "—"}</dd>
          </div>
          <div className="min-w-0 xl:col-span-2">
            <dt className="text-xs font-medium text-muted-foreground">
              Package URL (PURL)
            </dt>
            <dd className="mt-1 break-all font-mono text-sm">
              {record.purl || "—"}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs font-medium text-muted-foreground">
              First detected
            </dt>
            <dd className="mt-1 text-sm">
              {formatDatabaseTimestamp(record.first_seen)}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs font-medium text-muted-foreground">
              Last detected
            </dt>
            <dd className="mt-1 text-sm">
              {formatDatabaseTimestamp(record.last_seen)}
            </dd>
          </div>
        </dl>
      </CardContent>
    </Card>
  );
}

const severityOrder = [
  "Critical",
  "High",
  "Medium",
  "Low",
  "Negligible",
  "Unknown",
] as const;
type Severity = (typeof severityOrder)[number];
const severityColors: Record<Severity, string> = {
  Critical: "#dc2626",
  High: "#ea580c",
  Medium: "#d69e00",
  Low: "#2563eb",
  Negligible: "#16a34a",
  Unknown: "#64748b",
};
const severityConfig = Object.fromEntries(
  severityOrder.map((severity) => [
    severity,
    { label: severity, color: severityColors[severity] },
  ]),
) as ChartConfig;

export function PackageSeverityCard({
  counts,
  loading = false,
}: {
  counts: SeverityCounts | null;
  loading?: boolean;
}) {
  const total =
    counts === null
      ? null
      : severityOrder.reduce((sum, severity) => sum + counts[severity], 0);
  const chartData =
    counts === null
      ? []
      : severityOrder
          .filter((severity) => counts[severity] > 0)
          .map((severity) => ({
            name: severity,
            count: counts[severity],
            fill: severityColors[severity],
          }));
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>Vulnerabilities by severity</CardTitle>
        <CardDescription>
          Distinct currently open vulnerabilities for this package.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid items-center gap-6 md:grid-cols-[minmax(0,18rem)_1fr]">
        <div className="relative mx-auto w-full max-w-72">
          {total === null ? (
            <div className="flex aspect-square items-center justify-center rounded-full border-8 border-dashed border-muted text-sm text-muted-foreground">
              {loading ? "Loading…" : "Unavailable"}
            </div>
          ) : total === 0 ? (
            <div className="flex aspect-square items-center justify-center rounded-full border border-dashed text-sm text-muted-foreground">
              No vulnerabilities found
            </div>
          ) : (
            <>
              <ChartContainer
                config={severityConfig}
                className="aspect-square w-full"
              >
                <PieChart>
                  <ChartTooltip content={<ChartTooltipContent hideLabel />} />
                  <Pie
                    data={chartData}
                    dataKey="count"
                    nameKey="name"
                    innerRadius="62%"
                    outerRadius="85%"
                    stroke="var(--card)"
                    strokeWidth={3}
                  >
                    {chartData.map((item) => (
                      <Cell key={item.name} fill={item.fill} />
                    ))}
                  </Pie>
                </PieChart>
              </ChartContainer>
              <div
                className="pointer-events-none absolute inset-0 flex items-center justify-center text-3xl font-semibold tabular-nums"
                aria-hidden="true"
              >
                {total.toLocaleString()}
              </div>
            </>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {severityOrder.map((severity) => (
            <div key={severity} className="rounded-lg border p-3">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: severityColors[severity] }}
                />
                {severity}
              </div>
              <p className="mt-2 text-xl font-semibold tabular-nums">
                {counts === null
                  ? loading
                    ? "…"
                    : "—"
                  : counts[severity].toLocaleString()}
              </p>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

export function PackageVulnerabilitiesTable({
  rows,
  total,
  loading,
  hasMore,
  error,
  query,
  activeFilter,
  onQueryChange,
  onLoadMore,
  onRetry,
}: {
  rows: PackageFinding[];
  total: number | null;
  loading: boolean;
  hasMore: boolean;
  error: string | null;
  query: string;
  activeFilter: string;
  onQueryChange: (value: string) => void;
  onLoadMore: () => void;
  onRetry: () => void;
}) {
  return (
    <Card className="flex h-[30rem] min-h-0 min-w-0 max-w-full flex-col">
      <CardHeader className="gap-4 sm:flex sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle>Associated vulnerabilities</CardTitle>
          <CardDescription>
            One row per vulnerability ID. An open finding is shown when
            available.
          </CardDescription>
        </div>
        <div className="relative w-full sm:max-w-xs">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Filter vulnerability findings"
            placeholder="Filter findings…"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            className="h-9 pl-9"
          />
        </div>
      </CardHeader>
      <CardContent className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
        <InfiniteTableViewport
          key={activeFilter}
          label="Associated vulnerabilities"
          itemCount={rows.length}
          hasMore={hasMore && !error}
          loading={loading}
          onLoadMore={onLoadMore}
        >
          <Table className="min-w-[780px]">
            <TableHeader>
              <TableRow>
                <TableHead>Vulnerability ID</TableHead>
                <TableHead>Severity</TableHead>
                <TableHead>CVSS score</TableHead>
                <TableHead>Fix state</TableHead>
                <TableHead>Fixed versions</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Last detected</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading && rows.length === 0 ? (
                Array.from({ length: 5 }, (_, index) => (
                  <TableRow key={index}>
                    <TableCell colSpan={7}>
                      <Skeleton className="h-5 w-full" />
                    </TableCell>
                  </TableRow>
                ))
              ) : rows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="h-24 text-center text-muted-foreground"
                  >
                    {error
                      ? "Unable to load vulnerability findings."
                      : activeFilter
                        ? "No findings match this filter."
                        : "No vulnerability findings associated with this package."}
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-medium">
                      {row.vulnerability_id}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{row.severity}</Badge>
                    </TableCell>
                    <TableCell>
                      {row.cvss_score === null
                        ? "—"
                        : row.cvss_score.toFixed(1)}
                    </TableCell>
                    <TableCell>{row.fix_state || "—"}</TableCell>
                    <TableCell className="max-w-64 break-words">
                      {row.fixed_versions.join(", ") || "—"}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          row.status === "open" ? "secondary" : "outline"
                        }
                      >
                        {row.status === "not_detected"
                          ? "Not detected"
                          : row.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {formatDatabaseTimestamp(row.last_seen)}
                    </TableCell>
                  </TableRow>
                ))
              )}
              {loading && rows.length > 0 && (
                <TableRow>
                  <TableCell colSpan={7}>
                    <Skeleton className="h-5 w-full" />
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </InfiniteTableViewport>
        {error && (
          <div
            role="alert"
            className="flex flex-wrap items-center gap-3 text-sm text-destructive"
          >
            <span>Could not load vulnerability findings: {error}</span>
            <Button variant="outline" size="sm" onClick={onRetry}>
              Try again
            </Button>
          </div>
        )}
        <span role="status" className="text-sm text-muted-foreground">
          {rows.length.toLocaleString()}
          {total !== null ? ` of ${total.toLocaleString()}` : ""} finding
          {total === 1 ? "" : "s"}
          {loading
            ? " · Loading…"
            : hasMore && !error
              ? " · More available"
              : ""}
        </span>
      </CardContent>
    </Card>
  );
}

export type PackageSbomRow = {
  id: string;
  agent: { id: string; name: string };
  scan_target: string;
  status: string;
  received_at: string;
  processed_at: string | null;
  scan_id: string | null;
  total_rows: number;
};

type PackageSbomsTableProps = {
  rows: PackageSbomRow[];
  total: number | null;
  loading: boolean;
  hasMore: boolean;
  error: string | null;
  onLoadMore: () => void;
  onRetry: () => void;
};

export function PackageSbomsTable({
  rows,
  total,
  loading,
  hasMore,
  error,
  onLoadMore,
  onRetry,
}: PackageSbomsTableProps) {
  return (
    <Card className="flex h-[30rem] min-h-0 min-w-0 max-w-full flex-col">
      <CardHeader>
        <CardTitle>Associated SBOMs</CardTitle>
        <CardDescription>Historical observations.</CardDescription>
      </CardHeader>
      <CardContent className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
        <InfiniteTableViewport
          label="Associated SBOMs"
          itemCount={rows.length}
          hasMore={hasMore && !error}
          loading={loading}
          onLoadMore={onLoadMore}
        >
          <Table className="min-w-[850px]">
            <TableHeader>
              <TableRow>
                <TableHead>SBOM</TableHead>
                <TableHead>Agent name</TableHead>
                <TableHead>Scan target</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Received at</TableHead>
                <TableHead>Associated scan</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading && rows.length === 0 ? (
                Array.from({ length: 5 }, (_, index) => (
                  <TableRow key={index}>
                    <TableCell colSpan={6}>
                      <Skeleton className="h-5 w-full" />
                    </TableCell>
                  </TableRow>
                ))
              ) : rows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={6}
                    className="h-24 text-center text-muted-foreground"
                  >
                    {error
                      ? "Unable to load associated SBOMs."
                      : "No associated SBOMs."}
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>
                      <Link
                        to={`/sboms/${encodeURIComponent(row.id)}`}
                        className={buttonVariants({
                          variant: "outline",
                          size: "sm",
                        })}
                        aria-label={`View SBOM ${row.id}`}
                      >
                        View <ArrowRightIcon className="size-4" />
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Link
                        to={`/agents/${encodeURIComponent(row.agent.id)}`}
                        className="text-primary hover:underline"
                      >
                        {row.agent.name}
                      </Link>
                    </TableCell>
                    <TableCell>{row.scan_target}</TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          row.status === "failed"
                            ? "destructive"
                            : row.status === "completed"
                              ? "secondary"
                              : "outline"
                        }
                      >
                        {row.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {formatDatabaseTimestamp(row.received_at)}
                    </TableCell>
                    <TableCell>
                      {row.scan_id ? (
                        <Link
                          to={`/scans/${encodeURIComponent(row.scan_id)}`}
                          className={buttonVariants({
                            variant: "outline",
                            size: "sm",
                          })}
                          aria-label={`View scan ${row.scan_id}`}
                        >
                          View <ArrowRightIcon className="size-4" />
                        </Link>
                      ) : (
                        <span className="text-muted-foreground">
                          No scan yet
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
              {loading && rows.length > 0 && (
                <TableRow>
                  <TableCell colSpan={6}>
                    <Skeleton className="h-5 w-full" />
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </InfiniteTableViewport>
        {error && (
          <div
            role="alert"
            className="flex flex-wrap items-center gap-3 text-sm text-destructive"
          >
            <span>Could not load associated SBOMs: {error}</span>
            <Button variant="outline" size="sm" onClick={onRetry}>
              Try again
            </Button>
          </div>
        )}
        <span role="status" className="text-sm text-muted-foreground">
          {rows.length.toLocaleString()}
          {total !== null ? ` of ${total.toLocaleString()}` : ""} associated
          SBOM{total === 1 ? "" : "s"}
          {loading
            ? " · Loading…"
            : hasMore && !error
              ? " · More available"
              : ""}
        </span>
      </CardContent>
    </Card>
  );
}
