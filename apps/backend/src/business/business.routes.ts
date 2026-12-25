import type { Router } from "express";
import type { DbClient } from "../common/database/prisma.js";
import type { Env } from "../config/env.js";
import { clients } from "./clients.js";
import { createCrudRouter } from "../common/http/crud-router.js";
import { domains } from "./domains.js";
import { projects } from "./projects.js";
import { vms } from "./vms.js";

/** Clients, projects, domains and VMs. */
export const createBusinessRouters = (db: DbClient, env: Env): [path: string, router: Router][] => [
  ["/clients", createCrudRouter(db, env, clients)],
  ["/projects", createCrudRouter(db, env, projects)],
  ["/domains", createCrudRouter(db, env, domains)],
  ["/vms", createCrudRouter(db, env, vms)],
];
