import { useEffect, useRef, type ReactNode, type UIEvent } from "react";

type InfiniteTableViewportProps = {
  label: string;
  itemCount: number;
  hasMore: boolean;
  loading: boolean;
  onLoadMore: () => void;
  children: ReactNode;
};

export function InfiniteTableViewport({
  label,
  itemCount,
  hasMore,
  loading,
  onLoadMore,
  children,
}: InfiniteTableViewportProps) {
  const viewportRef = useRef<HTMLDivElement>(null);

  function checkBottom(element: HTMLDivElement) {
    if (
      hasMore &&
      !loading &&
      element.scrollHeight - element.scrollTop - element.clientHeight < 120
    ) {
      onLoadMore();
    }
  }

  useEffect(() => {
    const element = viewportRef.current;
    if (element) checkBottom(element);
  // Recheck when rows arrive so a short batch can fill the viewport.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemCount, hasMore, loading]);

  function handleScroll(event: UIEvent<HTMLDivElement>) {
    checkBottom(event.currentTarget);
  }

  return (
    <div
      ref={viewportRef}
      role="region"
      aria-label={label}
      tabIndex={0}
      onScroll={handleScroll}
      className="min-h-0 min-w-0 max-w-full flex-1 overflow-auto overscroll-contain rounded-lg border [&_[data-slot=table-container]]:overflow-visible [&_[data-slot=table-header]_th]:sticky [&_[data-slot=table-header]_th]:top-0 [&_[data-slot=table-header]_th]:z-20 [&_[data-slot=table-header]_th]:bg-card"
    >
      {children}
    </div>
  );
}
