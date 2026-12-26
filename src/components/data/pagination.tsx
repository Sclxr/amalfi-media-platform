import Link from "next/link";
import { pageHref, type PageResult } from "@/lib/pagination";

export function Pagination({
  pathname,
  params,
  result,
}: {
  pathname: string;
  params: Record<string, string | undefined>;
  result: Pick<PageResult<unknown>, "page" | "pageCount" | "total" | "pageSize">;
}) {
  if (result.total <= result.pageSize) return null;
  const previous = result.page > 1 ? pageHref(pathname, params, result.page - 1) : null;
  const next = result.page < result.pageCount ? pageHref(pathname, params, result.page + 1) : null;
  const start = (result.page - 1) * result.pageSize + 1;
  const end = Math.min(result.total, result.page * result.pageSize);
  return (
    <nav className="flex flex-wrap items-center justify-between gap-3 text-sm" aria-label="Pagination">
      <p className="text-muted-foreground">
        {start}–{end} of {result.total}
      </p>
      <div className="flex items-center gap-2">
        {previous ? (
          <Link className="inline-flex min-h-12 items-center rounded-xl border border-border px-4" href={previous}>
            Previous
          </Link>
        ) : (
          <span className="inline-flex min-h-12 items-center rounded-xl border border-border px-4 text-muted-foreground">Previous</span>
        )}
        <span className="tabular-nums text-muted-foreground">
          Page {result.page} of {result.pageCount}
        </span>
        {next ? (
          <Link className="inline-flex min-h-12 items-center rounded-xl border border-border px-4" href={next}>
            Next
          </Link>
        ) : (
          <span className="inline-flex min-h-12 items-center rounded-xl border border-border px-4 text-muted-foreground">Next</span>
        )}
      </div>
    </nav>
  );
}
