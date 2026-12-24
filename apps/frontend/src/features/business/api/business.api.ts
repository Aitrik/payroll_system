import { z, type ZodTypeAny } from "zod";
import { apiCommand, apiRequest, ENDPOINTS, listOf } from "@/shared/api";
import {
  clientSchema,
  domainSchema,
  projectSchema,
  vmSchema,
  type clientFormSchema,
  type domainFormSchema,
  type projectFormSchema,
  type vmFormSchema,
} from "../schemas/business.schemas";

/** The same four requests for each kind of record. */
function resourceApi<Row extends ZodTypeAny, Form extends ZodTypeAny>(
  endpoint: { list: string; detail: (id: string) => string },
  row: Row,
) {
  const one = z.object({ data: row });
  return {
    list: () => apiRequest({ url: endpoint.list }, listOf(row)),
    /** Adds a record when there is no ID. */
    save: (id: string | null, data: z.output<Form>) =>
      apiRequest(id ? { url: endpoint.detail(id), method: "PUT", data } : { url: endpoint.list, method: "POST", data }, one),
    remove: (id: string) => apiCommand({ url: endpoint.detail(id), method: "DELETE" }),
  };
}

export const businessApi = {
  clients: resourceApi<typeof clientSchema, typeof clientFormSchema>(ENDPOINTS.clients, clientSchema),
  projects: resourceApi<typeof projectSchema, typeof projectFormSchema>(ENDPOINTS.projects, projectSchema),
  domains: resourceApi<typeof domainSchema, typeof domainFormSchema>(ENDPOINTS.domains, domainSchema),
  vms: resourceApi<typeof vmSchema, typeof vmFormSchema>(ENDPOINTS.vms, vmSchema),
};
