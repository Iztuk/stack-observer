import { useState } from "react";
import { ArrowRightIcon, RefreshCwIcon, SearchIcon } from "lucide-react";
import { Link } from "react-router";
import { formatDatabaseTimestamp } from "@/src/lib/format-database-timestamp";
import { DashboardShell } from "@/components/dashboard-shell";
import { InfiniteTableViewport } from "@/components/infinite-table-viewport";
import { useInfiniteApiList } from "@/components/use-infinite-api-list";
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

type Scan = {
  id: string;
  sbom_id: string;
  package_count: number;
  vulnerability_count: number;
  scanned_at: string;
};

export default function ScansPage() {
  const [query, setQuery] = useState("");
  const {
    rows,
    total,
    loading,
    hasMore,
    error,
    activeFilter,
    loadMore,
    reload,
    retryLoad,
  } = useInfiniteApiList<Scan>("/api/scans", 25, query);

  return (
    <DashboardShell title="Scans">
      <div className="flex h-full min-h-0 min-w-0 max-w-full flex-1 flex-col gap-6 p-4 md:p-6">
        <div className="flex shrink-0 flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Scans</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Vulnerability scans completed by the platform.
            </p>
          </div>
          <Button variant="outline" disabled={loading} onClick={reload}>
            <RefreshCwIcon className="size-4" /> Refresh
          </Button>
        </div>
        <Card className="min-h-0 min-w-0 max-w-full flex-1">
          <CardHeader className="gap-4 sm:flex sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>All scans</CardTitle>
              <CardDescription>Scroll to load more scans.</CardDescription>
            </div>
            <div className="relative w-full sm:max-w-xs">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label="Filter scans"
                placeholder="Filter scans…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className="h-9 pl-9"
              />
            </div>
          </CardHeader>
          <CardContent className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
            <InfiniteTableViewport
              key={activeFilter}
              label="Scans"
              itemCount={rows.length}
              hasMore={hasMore && !error}
              loading={loading}
              onLoadMore={loadMore}
            >
              <Table className="min-w-[740px]">
                <TableHeader>
                  <TableRow>
                    <TableHead>Scanned</TableHead>
                    <TableHead>Scan ID</TableHead>
                    <TableHead>SBOM ID</TableHead>
                    <TableHead>Packages</TableHead>
                    <TableHead>Vulnerabilities</TableHead>
                    <TableHead className="sticky right-0 z-10 w-24 bg-card text-right">
                      <span className="sr-only">Actions</span>
                    </TableHead>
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
                  ) : rows.length ? (
                    rows.map((row) => (
                      <TableRow key={row.id} className="group">
                        <TableCell>
                          {formatDatabaseTimestamp(row.scanned_at)}
                        </TableCell>
                        <TableCell>
                          <span
                            className="block max-w-36 truncate font-mono text-xs"
                            title={row.id}
                          >
                            {row.id}
                          </span>
                        </TableCell>
                        <TableCell>
                          <Link
                            to={`/sboms/${encodeURIComponent(row.sbom_id)}`}
                            className="block max-w-36 truncate font-mono text-xs text-primary hover:underline"
                            title={row.sbom_id}
                          >
                            {row.sbom_id}
                          </Link>
                        </TableCell>
                        <TableCell className="tabular-nums">
                          {row.package_count.toLocaleString()}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              row.vulnerability_count > 0
                                ? "destructive"
                                : "secondary"
                            }
                          >
                            {row.vulnerability_count.toLocaleString()}
                          </Badge>
                        </TableCell>
                        <TableCell className="sticky right-0 z-10 bg-card text-right group-hover:bg-muted/50">
                          <Link
                            to={`/scans/${encodeURIComponent(row.id)}`}
                            className={buttonVariants({
                              variant: "outline",
                              size: "sm",
                            })}
                            aria-label={`View scan ${row.id}`}
                          >
                            View <ArrowRightIcon className="size-4" />
                          </Link>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell
                        colSpan={6}
                        className="h-28 text-center text-muted-foreground"
                      >
                        {activeFilter
                          ? "No scans match this filter."
                          : "No scans found."}
                      </TableCell>
                    </TableRow>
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
                <span>Could not load scans: {error}</span>
                <Button variant="outline" size="sm" onClick={retryLoad}>
                  Try again
                </Button>
              </div>
            )}
            <div className="shrink-0 text-sm text-muted-foreground">
              <span role="status">
                {rows.length.toLocaleString()}
                {total === null
                  ? " loaded"
                  : ` of ${total.toLocaleString()} loaded`}
                {loading
                  ? " · Loading more…"
                  : !hasMore && !error
                    ? " · All records loaded"
                    : ""}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>
    </DashboardShell>
  );
}
