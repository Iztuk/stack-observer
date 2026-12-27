import { useState } from "react";
import { ArrowRightIcon, RefreshCwIcon, SearchIcon } from "lucide-react";
import { Link } from "react-router";
import { formatDatabaseTimestamp } from "@/src/lib/format-database-timestamp";
import { DashboardShell } from "@/components/dashboard-shell";
import { InfiniteTableViewport } from "@/components/infinite-table-viewport";
import { useInfiniteApiList } from "@/components/use-infinite-api-list";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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

type PackageRow = {
  id: string;
  name: string;
  version: string;
  type: string;
  language: string;
  purl: string;
  first_seen: string;
  last_seen: string;
  total_rows: number;
};

export default function PackagesPage() {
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
  } = useInfiniteApiList<PackageRow>("/api/packages", 25, query);

  return (
    <DashboardShell title="Packages">
      <div className="flex h-full min-h-0 min-w-0 max-w-full flex-1 flex-col gap-6 p-4 md:p-6">
        <div className="flex shrink-0 flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Packages</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Packages cataloged from received SBOMs.
            </p>
          </div>
          <Button variant="outline" onClick={reload} disabled={loading}>
            <RefreshCwIcon className="size-4" /> Refresh
          </Button>
        </div>

        <Card className="min-h-0 min-w-0 max-w-full flex-1">
          <CardHeader className="gap-4 sm:flex sm:flex-row sm:items-center sm:justify-between">
            <CardTitle>Package catalog</CardTitle>
            <div className="relative w-full sm:max-w-xs">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label="Filter packages"
                placeholder="Filter packages…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className="h-9 pl-9"
              />
            </div>
          </CardHeader>
          <CardContent className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
            <InfiniteTableViewport
              key={activeFilter}
              label="Packages"
              itemCount={rows.length}
              hasMore={hasMore && !error}
              loading={loading}
              onLoadMore={loadMore}
            >
              <Table className="min-w-[1210px]">
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Version</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Language</TableHead>
                    <TableHead>Package URL</TableHead>
                    <TableHead>First seen</TableHead>
                    <TableHead>Last seen</TableHead>
                    <TableHead className="sticky right-0 z-10 w-24 bg-card text-right">
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading && rows.length === 0 ? (
                    Array.from({ length: 5 }, (_, index) => (
                      <TableRow key={index}>
                        <TableCell colSpan={8}>
                          <Skeleton className="h-5 w-full" />
                        </TableCell>
                      </TableRow>
                    ))
                  ) : rows.length ? (
                    rows.map((row) => (
                      <TableRow key={row.id} className="group">
                        <TableCell className="font-medium">
                          <span
                            className="block max-w-72 truncate"
                            title={row.name}
                          >
                            {row.name}
                          </span>
                        </TableCell>
                        <TableCell>{row.version || "—"}</TableCell>
                        <TableCell>{row.type || "—"}</TableCell>
                        <TableCell>{row.language || "—"}</TableCell>
                        <TableCell>
                          <span
                            className="block max-w-72 truncate font-mono text-xs"
                            title={row.purl}
                          >
                            {row.purl || "—"}
                          </span>
                        </TableCell>
                        <TableCell>
                          {formatDatabaseTimestamp(row.first_seen)}
                        </TableCell>
                        <TableCell>
                          {formatDatabaseTimestamp(row.last_seen)}
                        </TableCell>
                        <TableCell className="sticky right-0 z-10 bg-card text-right group-hover:bg-[color-mix(in_oklch,var(--muted)_50%,var(--card))]">
                          <Link
                            to={`/packages/${encodeURIComponent(row.id)}`}
                            className={buttonVariants({
                              variant: "outline",
                              size: "sm",
                            })}
                            aria-label={`View package ${row.name} ${row.version}`}
                          >
                            View <ArrowRightIcon className="size-4" />
                          </Link>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell
                        colSpan={8}
                        className="h-28 text-center text-muted-foreground"
                      >
                        {activeFilter
                          ? "No packages match this filter."
                          : "No packages found."}
                      </TableCell>
                    </TableRow>
                  )}
                  {loading && rows.length > 0 && (
                    <TableRow>
                      <TableCell colSpan={8}>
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
                <span>Could not load packages: {error}</span>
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
