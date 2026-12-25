import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { ConflictError } from "../common/errors/app-error.js";

export const formatEmployeeCode = (prefix: string, digits: number, number: number) => `${prefix}${String(number).padStart(digits, "0")}`;

/** Codes typed by hand or brought over from another system. */
export const typedEmployeeCode = z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9/_.-]{0,29}$/, "Use up to 30 letters, digits, or - _ / . and no spaces");

/**
 * One more than the highest number used in the company's format, such as EMP046. For the first code in
 * a new format the numbers of the other codes count on, except long ones: those are dates, not counters.
 */
export async function nextEmployeeCode(tx: Prisma.TransactionClient, companyId: bigint): Promise<string> {
  const { employeeCodePrefix, employeeCodeDigits } = await tx.company.findUniqueOrThrow({
    where: { id: companyId }, select: { employeeCodePrefix: true, employeeCodeDigits: true },
  });
  const codes = (await tx.employee.findMany({ where: { companyId }, select: { employeeCode: true } })).map((e) => e.employeeCode.toUpperCase());
  const inFormat = codes
    .filter((code) => code.startsWith(employeeCodePrefix))
    .map((code) => code.slice(employeeCodePrefix.length))
    .filter((rest) => /^\d{1,9}$/.test(rest));
  const numbers = inFormat.length > 0 ? inFormat : codes.flatMap((code) => /(?<!\d)\d{1,6}$/.exec(code) ?? []);
  const last = numbers.reduce((highest, number) => Math.max(highest, Number(number)), 0);
  return formatEmployeeCode(employeeCodePrefix, employeeCodeDigits, last + 1);
}

/**
 * The code typed for an employee, or the next one. Makes others who are adding an employee wait
 * until this one is saved, so nobody gets the same code.
 */
export async function takeEmployeeCode(tx: Prisma.TransactionClient, companyId: bigint, typed?: string, employeeId?: bigint): Promise<string> {
  // NO KEY: saving anything else that belongs to the company doesn't have to wait.
  await tx.$queryRaw`SELECT 1 FROM companies WHERE id = ${companyId} FOR NO KEY UPDATE`;
  if (!typed) return nextEmployeeCode(tx, companyId);
  // Compared here, because the database's own case-insensitive match reads "_" as any character.
  const employees = await tx.employee.findMany({ where: { companyId }, select: { id: true, firstName: true, lastName: true, employeeCode: true } });
  const taken = employees.find((e) => e.id !== employeeId && e.employeeCode.toLowerCase() === typed.toLowerCase());
  if (taken) throw new ConflictError(`${taken.firstName} ${taken.lastName} already has the employee code ${taken.employeeCode}`);
  return typed;
}
