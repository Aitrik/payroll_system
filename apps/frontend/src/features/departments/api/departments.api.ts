import { z } from "zod";
import { apiCommand, apiRequest, ENDPOINTS, listOf } from "@/shared/api";
import { departmentSchema } from "../schemas/department.schemas";

const oneSchema = z.object({ data: departmentSchema });

export const departmentsApi = {
  list: () => apiRequest({ url: ENDPOINTS.departments.list }, listOf(departmentSchema)),
  create: (name: string) => apiRequest({ url: ENDPOINTS.departments.list, method: "POST", data: { name } }, oneSchema),
  rename: (id: string, name: string) =>
    apiRequest({ url: ENDPOINTS.departments.detail(id), method: "PATCH", data: { name } }, oneSchema),
  remove: (id: string) => apiCommand({ url: ENDPOINTS.departments.detail(id), method: "DELETE" }),
};
