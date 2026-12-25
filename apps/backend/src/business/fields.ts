import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { NotFoundError } from "../common/errors/app-error.js";
import { toPaise } from "../common/format.js";

export const BUSINESS_ACCESS = { view: ["business.view"], manage: "business.manage" } as const;

// Fields shared by clients, projects, domains and VMs. A form sends every field; empty ones become null.

export const requiredName = z.string().trim().min(1).max(200);
export const optionalText = (max = 200) => z.string().trim().max(max).nullish().transform((v) => v || null);
export const optionalDate = z.string().date().nullish().transform((v) => (v ? new Date(v) : null));
export const optionalId = z.string().uuid().nullish().transform((v) => v ?? null);
export const optionalCount = z.number().int().min(1).max(1_000_000).nullish().transform((v) => v ?? null);
export const optionalCost = z.number().min(0).max(1e10).nullish().transform((v) => (v === null || v === undefined ? null : toPaise(v)));

export const LINKS = {
  client: { select: { id: true, name: true } },
  project: { select: { id: true, name: true, client: { select: { id: true, name: true } } } },
} as const;

interface Link { id: string; name: string }
export const serializeLinks = (row: { client: Link | null; project: (Link & { client: Link | null }) | null }) => ({
  project: row.project && { id: row.project.id, name: row.project.name },
  client: row.project?.client ?? row.client,
});

export async function requireClient(tx: Prisma.TransactionClient, companyId: bigint, id: string | null): Promise<void> {
  if (id && !(await tx.client.findFirst({ where: { id, companyId }, select: { id: true } }))) throw new NotFoundError("Client not found");
}

/** Checks the project and client of a domain or VM. A project's own client wins, so the two can't disagree. */
export async function resolveLinks<T extends { projectId: string | null; clientId: string | null }>(
  tx: Prisma.TransactionClient,
  companyId: bigint,
  input: T,
): Promise<T> {
  if (input.projectId) {
    const project = await tx.project.findFirst({ where: { id: input.projectId, companyId }, select: { clientId: true } });
    if (!project) throw new NotFoundError("Project not found");
    if (project.clientId) return { ...input, clientId: null };
  }
  await requireClient(tx, companyId, input.clientId);
  return input;
}
