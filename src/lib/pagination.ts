export const PAGE_SIZE = 50;

export type PageResult<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
};

export function parsePage(value?: string | number | null): number {
  const page = typeof value === "number" ? value : Number(value);
  return Number.isInteger(page) && page > 0 ? page : 1;
}

export function parsePageSize(value?: string | number | null, fallback = PAGE_SIZE): number {
  const size = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(size) || size < 1) return fallback;
  return Math.min(size, 200);
}

export function pageWindow(page: number, pageSize = PAGE_SIZE) {
  const safePage = parsePage(page);
  const safeSize = parsePageSize(pageSize);
  return { skip: (safePage - 1) * safeSize, take: safeSize, page: safePage, pageSize: safeSize };
}

export function toPageResult<T>(items: T[], total: number, page: number, pageSize: number): PageResult<T> {
  const safeSize = parsePageSize(pageSize);
  const pageCount = Math.max(1, Math.ceil(total / safeSize));
  const safePage = Math.min(parsePage(page), pageCount);
  return { items, total, page: safePage, pageSize: safeSize, pageCount };
}

export function paginateItems<T>(items: T[], page: number, pageSize = PAGE_SIZE): PageResult<T> {
  const window = pageWindow(page, pageSize);
  const total = items.length;
  const pageCount = Math.max(1, Math.ceil(total / window.pageSize));
  const safePage = Math.min(window.page, pageCount);
  const start = (safePage - 1) * window.pageSize;
  return {
    items: items.slice(start, start + window.pageSize),
    total,
    page: safePage,
    pageSize: window.pageSize,
    pageCount,
  };
}

export function pageHref(pathname: string, params: Record<string, string | undefined>, page: number) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value);
  }
  if (page > 1) search.set("page", String(page));
  else search.delete("page");
  const query = search.toString();
  return query ? `${pathname}?${query}` : pathname;
}
