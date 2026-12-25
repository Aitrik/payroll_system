import type { Prisma } from "@prisma/client";
import { ValidationError } from "../common/errors/app-error.js";

const LISTS = {
  department: { called: "department", page: "Departments" },
  designation: { called: "designation", page: "Masters" },
  workLocation: { called: "work location", page: "Masters" },
};

/** A name as it is spelled in the company's list. Employees can only have names from it. */
export async function requireListed(tx: Prisma.TransactionClient, companyId: bigint, list: keyof typeof LISTS, name: string): Promise<string> {
  const query = { where: { companyId, name: { equals: name.trim(), mode: "insensitive" as const } }, select: { name: true } };
  const found = await (list === "department" ? tx.department.findFirst(query)
    : list === "designation" ? tx.designation.findFirst(query)
    : tx.workLocation.findFirst(query));
  const { called, page } = LISTS[list];
  if (!found) throw new ValidationError(`There is no ${called} called "${name}". Add it under ${page} first.`);
  return found.name;
}
