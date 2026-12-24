import { z } from "zod";
import { apiCommand, apiRequest, ENDPOINTS, listOf } from "@/shared/api";
import { runDetailSchema, runSummarySchema } from "../schemas/payroll.schemas";

const detail = z.object({ data: runDetailSchema });

export const payrollApi = {
  list: () => apiRequest({ url: ENDPOINTS.payroll.runs }, listOf(runSummarySchema)),
  get: (id: string) => apiRequest({ url: ENDPOINTS.payroll.run(id) }, detail),
  generate: (body: { financialYear: string; period: string }) =>
    apiRequest({ url: ENDPOINTS.payroll.runs, method: "POST", data: body, timeout: 60_000 }, detail),
  remove: (id: string) => apiCommand({ url: ENDPOINTS.payroll.run(id), method: "DELETE" }),
};
