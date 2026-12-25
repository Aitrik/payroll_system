import type { Request, Response } from "express";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { currentCompanyId, currentUser, refuseOwn } from "../common/context/request-context.js";
import type { DbClient } from "../common/database/prisma.js";
import { withTenant } from "../common/database/prisma.js";
import { NotFoundError, ValidationError } from "../common/errors/app-error.js";
import { toPaise, toRupees } from "../common/format.js";
import { publicIdParam } from "../common/http/request.js";
import { isProfessionalTaxState, PROFESSIONAL_TAX_STATES } from "./deductions/professional-tax.js";

const settingsSchema = z.object({
  esiEnabled: z.boolean(),
  tdsEnabled: z.boolean(),
  professionalTaxState: z.string().refine(isProfessionalTaxState, "Unknown state").nullable(),
});
const amount = z.number().min(0).max(1_000_000_000);
const taxSchema = z.object({
  method: z.enum(["automatic", "fixed", "none"]),
  fixedMonthlyRupees: amount,
  earlierIncomeRupees: amount,
  earlierTdsRupees: amount,
});

const SETTINGS = { esiEnabled: true, tdsEnabled: true, professionalTaxState: true, deductionsSetAt: true } satisfies Prisma.CompanySelect;

export class DeductionSettingsRepository {
  constructor(private readonly db: DbClient) {}

  get(companyId: bigint) {
    return withTenant(this.db, companyId, (tx) => tx.company.findUniqueOrThrow({ where: { id: companyId }, select: SETTINGS }));
  }

  update(companyId: bigint, actorId: bigint, data: z.output<typeof settingsSchema>) {
    return withTenant(this.db, companyId, async (tx) => {
      const before = await tx.company.findUniqueOrThrow({ where: { id: companyId }, select: SETTINGS });
      const after = await tx.company.update({ where: { id: companyId }, data: { ...data, deductionsSetAt: new Date() }, select: SETTINGS });
      const { deductionsSetAt: _, ...old } = before;
      await tx.auditLog.create({
        data: { companyId, actorId, action: "payroll.settings", entityType: "company", entityId: companyId.toString(), before: old, after: data },
      });
      return after;
    });
  }

  getTax(companyId: bigint, employeePublicId: string, financialYear: string) {
    return withTenant(this.db, companyId, async (tx) => {
      const { id: employeeId } = await this.requireEmployee(tx, companyId, employeePublicId);
      return tx.employeeTaxDetails.findFirst({ where: { companyId, employeeId, financialYear } });
    });
  }

  saveTax(companyId: bigint, actorId: bigint, employeePublicId: string, financialYear: string, tax: z.output<typeof taxSchema>) {
    return withTenant(this.db, companyId, async (tx) => {
      const { id: employeeId, userId } = await this.requireEmployee(tx, companyId, employeePublicId);
      refuseOwn(userId, "income tax details");
      const key = { companyId, employeeId, financialYear };
      const data = {
        method: tax.method,
        fixedMonthlyPaise: toPaise(tax.fixedMonthlyRupees),
        earlierIncomePaise: toPaise(tax.earlierIncomeRupees),
        earlierTdsPaise: toPaise(tax.earlierTdsRupees),
        updatedBy: actorId,
      };
      return tx.employeeTaxDetails.upsert({
        where: { companyId_employeeId_financialYear: key }, create: { ...key, ...data }, update: data,
      });
    });
  }

  private async requireEmployee(tx: Prisma.TransactionClient, companyId: bigint, publicId: string) {
    const employee = await tx.employee.findFirst({ where: { publicId, companyId }, select: { id: true, userId: true } });
    if (!employee) throw new NotFoundError("Employee not found");
    return employee;
  }
}

type Settings = Awaited<ReturnType<DeductionSettingsRepository["get"]>>;
const serializeSettings = ({ deductionsSetAt, ...settings }: Settings) => ({
  ...settings, isSet: deductionsSetAt !== null, states: PROFESSIONAL_TAX_STATES,
});

type Tax = Awaited<ReturnType<DeductionSettingsRepository["getTax"]>>;
const serializeTax = (tax: Tax) => ({
  isSet: tax !== null,
  method: tax?.method ?? "automatic",
  fixedMonthlyRupees: toRupees(tax?.fixedMonthlyPaise ?? 0n),
  earlierIncomeRupees: toRupees(tax?.earlierIncomePaise ?? 0n),
  earlierTdsRupees: toRupees(tax?.earlierTdsPaise ?? 0n),
});

/** Such as 2026-2027. */
function financialYearParam(req: Request): string {
  const year = String(req.params.financialYear);
  const [from, to] = year.split("-").map(Number);
  if (!/^\d{4}-\d{4}$/.test(year) || to !== from + 1) throw new ValidationError("Enter a financial year such as 2026-2027");
  return year;
}

export class DeductionSettingsController {
  constructor(private readonly repo: DeductionSettingsRepository) {}

  get = async (_req: Request, res: Response): Promise<void> => {
    res.json(serializeSettings(await this.repo.get(currentCompanyId())));
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const { companyId, userId } = currentUser();
    res.json(serializeSettings(await this.repo.update(companyId, userId, settingsSchema.parse(req.body))));
  };

  getTax = async (req: Request, res: Response): Promise<void> => {
    res.json(serializeTax(await this.repo.getTax(currentCompanyId(), publicIdParam(req, "Employee"), financialYearParam(req))));
  };

  saveTax = async (req: Request, res: Response): Promise<void> => {
    const { companyId, userId } = currentUser();
    const tax = taxSchema.parse(req.body);
    res.json(serializeTax(await this.repo.saveTax(companyId, userId, publicIdParam(req, "Employee"), financialYearParam(req), tax)));
  };
}
