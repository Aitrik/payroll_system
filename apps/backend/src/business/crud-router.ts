import { Prisma } from "@prisma/client";
import type { Request, Router } from "express";
import type { ZodType, ZodTypeDef } from "zod";
import { currentCompanyId } from "../common/context/request-context.js";
import type { DbClient } from "../common/database/prisma.js";
import { withTenant } from "../common/database/prisma.js";
import { ConflictError, NotFoundError } from "../common/errors/app-error.js";
import { createProtectedRouter } from "../common/http/protected-router.js";
import { publicIdParam } from "../common/http/request.js";
import type { Env } from "../config/env.js";

type Tx = Prisma.TransactionClient;
type Key = { id: string; companyId: bigint };

/** What differs between clients, projects, domains and VMs. */
export interface Resource<Row, Input> {
  /** For messages, such as "Client". */
  what: string;
  schema: ZodType<Input, ZodTypeDef, unknown>;
  serialize: (row: Row) => object;
  list: (tx: Tx, companyId: bigint) => Promise<Row[]>;
  find: (tx: Tx, key: Key) => Promise<Row | null>;
  /** Checks links to other records before saving. */
  check?: (tx: Tx, companyId: bigint, input: Input, id?: string) => Promise<Input>;
  create: (tx: Tx, companyId: bigint, input: Input) => Promise<{ id: string }>;
  update: (tx: Tx, key: Key, input: Input) => Promise<unknown>;
  remove: (tx: Tx, key: Key) => Promise<unknown>;
}

/** GET /, POST /, PUT /:id and DELETE /:id, always inside the signed-in user's company. */
export function createCrudRouter<Row, Input>(db: DbClient, env: Env, resource: Resource<Row, Input>): Router {
  const router = createProtectedRouter(db, env, "company_admin");
  const { what, schema, serialize } = resource;

  const run = async <T>(work: (tx: Tx, companyId: bigint) => Promise<T>): Promise<T> => {
    const companyId = currentCompanyId();
    try {
      return await withTenant(db, companyId, (tx) => work(tx, companyId));
    } catch (error) {
      const code = error instanceof Prisma.PrismaClientKnownRequestError ? error.code : null;
      if (code === "P2002") throw new ConflictError(`A ${what.toLowerCase()} with this name already exists`);
      if (code === "P2003") throw new ConflictError(`This ${what.toLowerCase()} is still in use. Remove it from its projects, domains and VMs first.`);
      throw error;
    }
  };
  const found = async (tx: Tx, key: Key): Promise<Row> => {
    const row = await resource.find(tx, key);
    if (!row) throw new NotFoundError(`${what} not found`);
    return row;
  };
  const idOf = (req: Request) => publicIdParam(req, what);

  router.get("/", async (_req, res) => {
    res.json({ data: (await run(resource.list)).map(serialize) });
  });

  router.post("/", async (req, res) => {
    const input = schema.parse(req.body);
    const row = await run(async (tx, companyId) => {
      const checked = resource.check ? await resource.check(tx, companyId, input) : input;
      const { id } = await resource.create(tx, companyId, checked);
      return found(tx, { id, companyId });
    });
    res.status(201).json({ data: serialize(row) });
  });

  router.put("/:id", async (req, res) => {
    const id = idOf(req);
    const input = schema.parse(req.body);
    const row = await run(async (tx, companyId) => {
      const key = { id, companyId };
      await found(tx, key);
      await resource.update(tx, key, resource.check ? await resource.check(tx, companyId, input, id) : input);
      return found(tx, key);
    });
    res.json({ data: serialize(row) });
  });

  router.delete("/:id", async (req, res) => {
    const id = idOf(req);
    await run(async (tx, companyId) => {
      await found(tx, { id, companyId });
      await resource.remove(tx, { id, companyId });
    });
    res.status(204).end();
  });

  return router;
}
