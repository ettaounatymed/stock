"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import React, { useState } from "react";

type ProductListProps<T> = {
  items: T[];
  emptyMessage: string;
  renderItem: (item: T) => React.ReactNode;
  layout?: "grid" | "stack";
  pageSize?: number;
};

export function ProductList<T>({ items, emptyMessage, renderItem, layout = "grid", pageSize }: ProductListProps<T>) {
  const [page, setPage] = useState(1);

  const effectivePageSize = pageSize && pageSize > 0 ? pageSize : items.length;

  if (items.length === 0) {
    return <p className="rounded-2xl border border-dashed border-white/10 bg-slate-950/40 p-4 text-sm text-slate-200">{emptyMessage}</p>;
  }

  const totalPages = Math.max(1, Math.ceil(items.length / effectivePageSize));
  const currentPage = Math.min(page, totalPages);
  const pageNumbers: Array<number | "ellipsis-start" | "ellipsis-end"> = totalPages <= 5
    ? Array.from({ length: totalPages }, (_, index) => index + 1)
    : currentPage <= 3
      ? [1, 2, 3, 4, "ellipsis-end", totalPages]
      : currentPage >= totalPages - 2
        ? [1, "ellipsis-start", totalPages - 3, totalPages - 2, totalPages - 1, totalPages]
        : [1, "ellipsis-start", currentPage - 1, currentPage, currentPage + 1, "ellipsis-end", totalPages];

  const start = (currentPage - 1) * effectivePageSize;
  const pageItems = items.slice(start, start + effectivePageSize);

  return (
    <div>
      <div className={layout === "stack" ? "grid gap-4" : "grid gap-4 md:grid-cols-2 2xl:grid-cols-3"}>{pageItems.map(renderItem)}</div>

      {totalPages > 1 && (
        <nav aria-label="Product pages" className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(1, Math.min(totalPages, p) - 1))}
            aria-label="Previous page"
            title="Previous page"
            className="grid h-10 w-10 place-items-center rounded-xl border border-blue-300/15 bg-[#091831] text-slate-200 transition hover:border-blue-300/30 hover:bg-blue-500/10 disabled:cursor-not-allowed disabled:opacity-40"
            disabled={currentPage === 1}
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>

          <span className="px-2 text-xs text-slate-400" aria-live="polite">
            {start + 1}–{Math.min(start + effectivePageSize, items.length)} / {items.length}
          </span>

          {pageNumbers.map((pageNumber) => typeof pageNumber === "number" ? (
            <button
              key={pageNumber}
              type="button"
              onClick={() => setPage(pageNumber)}
              aria-label={`Page ${pageNumber}`}
              aria-current={currentPage === pageNumber ? "page" : undefined}
              className={`h-10 min-w-10 rounded-xl border px-3 text-sm transition ${currentPage === pageNumber ? "border-blue-400/40 bg-blue-500/20 text-white" : "border-white/[0.06] bg-[#091831] text-slate-400 hover:border-blue-400/25 hover:text-white"}`}
            >
              {pageNumber}
            </button>
          ) : (
            <span key={pageNumber} className="px-1 text-slate-500" aria-hidden="true">…</span>
          ))}

          <button
            type="button"
            onClick={() => setPage((p) => Math.min(totalPages, Math.min(totalPages, p) + 1))}
            aria-label="Next page"
            title="Next page"
            className="grid h-10 w-10 place-items-center rounded-xl border border-blue-300/15 bg-[#091831] text-slate-200 transition hover:border-blue-300/30 hover:bg-blue-500/10 disabled:cursor-not-allowed disabled:opacity-40"
            disabled={currentPage === totalPages}
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </nav>
      )}
    </div>
  );
}