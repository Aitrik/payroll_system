import { z, type ZodTypeAny } from "zod";
import { apiCommand, apiRequest, ENDPOINTS, listOf } from "@/shared/api";
import {
  designationSchema,
  holidaySchema,
  leaveTypeSchema,
  setupSchema,
  workLocationSchema,
  type designationFormSchema,
  type holidayFormSchema,
  type leaveTypeFormSchema,
  type SetupChange,
  type workLocationFormSchema,
} from "../schemas/masters.schemas";

/** The same three requests for each list. */
function listApi<Row extends ZodTypeAny, Form extends ZodTypeAny>(endpoint: { list: string; detail: (id: string) => string }, row: Row) {
  const one = z.object({ data: row });
  return {
    list: async (): Promise<z.output<Row>[]> => (await apiRequest({ url: endpoint.list }, listOf(row))).data,
    /** Adds a record when there is no ID. */
    save: async ({ id, values: data }: { id: string | null; values: z.output<Form> }): Promise<z.output<Row>> =>
      (await apiRequest(id ? { url: endpoint.detail(id), method: "PUT", data } : { url: endpoint.list, method: "POST", data }, one)).data,
    remove: ({ id }: { id: string; name: string }) => apiCommand({ url: endpoint.detail(id), method: "DELETE" }),
  };
}

export const mastersApi = {
  designations: listApi<typeof designationSchema, typeof designationFormSchema>(ENDPOINTS.designations, designationSchema),
  workLocations: listApi<typeof workLocationSchema, typeof workLocationFormSchema>(ENDPOINTS.workLocations, workLocationSchema),
  holidays: listApi<typeof holidaySchema, typeof holidayFormSchema>(ENDPOINTS.holidays, holidaySchema),
  /** Leaves out dates that already have a holiday, and says how many were added. */
  addHolidays: async (holidays: { name: string; date: string }[]) =>
    (await apiRequest({ url: ENDPOINTS.holidays.many, method: "POST", data: { holidays } }, z.object({ data: z.object({ added: z.number() }) }))).data,
  leaveTypes: listApi<typeof leaveTypeSchema, typeof leaveTypeFormSchema>(ENDPOINTS.leaveTypes, leaveTypeSchema),
  setup: () => apiRequest({ url: ENDPOINTS.setup }, setupSchema),
  saveSetup: (data: SetupChange) => apiRequest({ url: ENDPOINTS.setup, method: "PATCH", data }, setupSchema),
};
