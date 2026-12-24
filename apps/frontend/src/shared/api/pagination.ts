import { z, type ZodTypeAny } from "zod";

export interface PageQuery {
  page: number;
  pageSize: number;
  sortField?: string;
  sortOrder?: "asc" | "desc";
}

export const MAX_PAGE_SIZE = 100;

export const listOf = <S extends ZodTypeAny>(item: S) => z.object({ data: z.array(item) });
export const pageOf = <S extends ZodTypeAny>(item: S) => z.object({ data: z.array(item), total: z.number() });

/** Reads every page, for dropdowns and totals that need the whole list. */
export async function fetchAllPages<T>(
  fetchPage: (query: PageQuery) => Promise<{ data: T[]; total: number }>,
): Promise<T[]> {
  const first = await fetchPage({ page: 1, pageSize: MAX_PAGE_SIZE });
  const pages = Math.ceil(first.total / MAX_PAGE_SIZE);
  const all = [...first.data];
  for (let page = 2; page <= pages; page++) {
    all.push(...(await fetchPage({ page, pageSize: MAX_PAGE_SIZE })).data);
  }
  return all;
}
