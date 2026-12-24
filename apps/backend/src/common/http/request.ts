import type { Request } from "express";
import { z } from "zod";
import { NotFoundError } from "../errors/app-error.js";

const ID = /^\d{1,18}$/;

/** A record ID inside a request body. */
export const idSchema = z.string().regex(ID, "Invalid ID").transform(BigInt);

/** The :id in the address. Anything that can't be an ID can't exist either. */
export function idParam(req: Request, what: string): bigint {
  const id = String(req.params.id);
  if (!ID.test(id)) throw new NotFoundError(`${what} not found`);
  return BigInt(id);
}

/** Like idParam, for records whose public ID is a UUID: employees and payroll runs. */
export function publicIdParam(req: Request, what: string): string {
  const id = z.string().uuid().safeParse(req.params.id);
  if (!id.success) throw new NotFoundError(`${what} not found`);
  return id.data;
}

/** An optional text filter such as ?search=. */
export function textQuery(req: Request, name: string): string | undefined {
  return req.query[name] ? String(req.query[name]) : undefined;
}

export interface PageQuery {
  page: number;
  pageSize: number;
  sortField: string;
  sortOrder: "asc" | "desc";
}

/** Reads ?page, ?pageSize (up to 100), ?sortField and ?sortOrder. */
export function pageQuery(req: Request, defaultSortField: string): PageQuery {
  const number = (name: string, fallback: number) => parseInt(String(req.query[name] ?? fallback), 10) || fallback;
  return {
    page: Math.max(1, number("page", 1)),
    pageSize: Math.min(100, Math.max(1, number("pageSize", 20))),
    sortField: textQuery(req, "sortField") ?? defaultSortField,
    sortOrder: req.query.sortOrder === "desc" ? "desc" : "asc",
  };
}
