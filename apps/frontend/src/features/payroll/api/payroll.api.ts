import { z } from "zod";
import { apiCommand, apiRequest, ENDPOINTS, listOf } from "@/shared/api";
import { ownPayslipSchema, runDetailSchema, runSummarySchema, suggestedLeaveSchema, type AdjustmentEntry } from "../schemas/payroll.schemas";

const detail = z.object({ data: runDetailSchema });
const summary = z.object({ data: runSummarySchema });

export const payrollApi = {
  list: () => apiRequest({ url: ENDPOINTS.payroll.runs }, listOf(runSummarySchema)),
  get: (id: string) => apiRequest({ url: ENDPOINTS.payroll.run(id) }, detail),
  generate: (body: { financialYear: string; period: string }) =>
    apiRequest({ url: ENDPOINTS.payroll.runs, method: "POST", data: body, timeout: 60_000 }, detail),
  recalculate: (id: string) =>
    apiRequest({ url: ENDPOINTS.payroll.recalculate(id), method: "POST", timeout: 60_000 }, detail),
  saveUnpaidLeave: (id: string, entries: { lineId: string; days: number }[]) =>
    apiRequest({ url: ENDPOINTS.payroll.unpaidLeave(id), method: "PUT", data: { entries }, timeout: 60_000 }, detail),
  suggestedLeave: (id: string) => apiRequest({ url: ENDPOINTS.payroll.suggestedLeave(id) }, suggestedLeaveSchema),
  saveAdjustments: (id: string, body: { basedOn: string; entries: AdjustmentEntry[] }) =>
    apiRequest({ url: ENDPOINTS.payroll.adjustments(id), method: "PUT", data: body, timeout: 60_000 }, detail),
  confirm: (id: string) => apiRequest({ url: ENDPOINTS.payroll.lock(id), method: "POST" }, summary),
  reopen: (id: string, reason: string) => apiRequest({ url: ENDPOINTS.payroll.unlock(id), method: "POST", data: { reason } }, summary),
  ownPayslips: () => apiRequest({ url: ENDPOINTS.payroll.ownPayslips }, listOf(ownPayslipSchema)),
  remove: (id: string) => apiCommand({ url: ENDPOINTS.payroll.run(id), method: "DELETE" }),
};
