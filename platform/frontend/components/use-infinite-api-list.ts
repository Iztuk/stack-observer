import { apiFetch } from "@/src/lib/api";
import { useEffect, useState } from "react";

type ListRow = { id?: string; total_rows?: number };

function defaultRowKey(row: ListRow): string {
  if (typeof row.id !== "string") throw new Error("List row is missing an ID");
  return row.id;
}

type Result<T> = {
  key: string;
  page: number;
  retry: number;
  rows: T[];
  total: number | null;
  hasMore: boolean;
  error: string | null;
};

export function useInfiniteApiList<T extends ListRow>(
  endpoint: string,
  batchSize: number,
  filter = "",
  getRowKey: (row: T) => string = defaultRowKey,
) {
  const [pagination, setPagination] = useState({ filter: filter.trim(), page: 1 });
  const [refresh, setRefresh] = useState(0);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<Result<T> | null>(null);
  const activeFilter = pagination.filter;
  const pendingFilter = filter.trim() !== activeFilter;
  const page = pagination.page;
  const key = JSON.stringify([endpoint, batchSize, activeFilter, refresh]);
  const loading = pendingFilter || result?.key !== key || result.page !== page || result.retry !== retry;
  const rows = !pendingFilter && result?.key === key ? result.rows : [];
  const total = !pendingFilter && result?.key === key ? result.total : null;
  const hasMore = result?.key === key ? result.hasMore : true;
  const error = !loading && result?.key === key ? result.error : null;

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      const nextFilter = filter.trim();
      setPagination((current) => current.filter === nextFilter
        ? current
        : { filter: nextFilter, page: 1 });
    }, 300);
    return () => window.clearTimeout(timeout);
  }, [filter]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(page), limit: String(batchSize) });
    if (activeFilter) params.set("filter", activeFilter);

    apiFetch(`${endpoint}?${params}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Request failed (${response.status})`);
        const data: unknown = await response.json();
        if (data !== null && !Array.isArray(data))
          throw new Error("Unexpected API response");
        return (data ?? []) as T[];
      })
      .then((batch) => {
        if (controller.signal.aborted) return;
        setResult((previous) => {
          const rows = page === 1
            ? batch
            : Array.from(new Map([...(previous?.key === key ? previous.rows : []), ...batch].map((row) => [getRowKey(row), row])).values());
          const reportedTotal = batch[0]?.total_rows;
          const total = typeof reportedTotal === "number" && Number.isSafeInteger(reportedTotal) && reportedTotal >= 0
            ? reportedTotal
            : page === 1
              ? batch.length === 0 ? 0 : null
              : previous?.key === key ? previous.total : null;

          return {
            key,
            page,
            retry,
            rows,
            total,
            hasMore: batch.length === batchSize && (total === null || rows.length < total),
            error: null,
          };
        });
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setResult((previous) => ({
          key,
          page,
          retry,
          rows: previous?.key === key ? previous.rows : [],
          total: previous?.key === key ? previous.total : null,
          hasMore: true,
          error: cause instanceof Error ? cause.message : "Unable to load records",
        }));
      });
    return () => controller.abort();
  }, [endpoint, page, batchSize, activeFilter, retry, key, getRowKey]);

  return {
    rows,
    total,
    loading,
    hasMore,
    error,
    activeFilter,
    loadMore: () => {
      if (!loading && hasMore && !error) setPagination({ filter: activeFilter, page: page + 1 });
    },
    reload: () => {
      setPagination({ filter: activeFilter, page: 1 });
      setRefresh((value) => value + 1);
    },
    retryLoad: () => setRetry((value) => value + 1),
  };
}
