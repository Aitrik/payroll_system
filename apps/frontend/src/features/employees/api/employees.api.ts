import { apiRequest, ENDPOINTS, listOf, pageOf, type PageQuery } from "@/shared/api";
import { employeeNameSchema, employeeSchema } from "../schemas/employee.schemas";

export interface EmployeeQuery extends PageQuery {
  search?: string;
  status?: string;
  department?: string;
}

export const employeesApi = {
  list: (query: EmployeeQuery) =>
    apiRequest({ url: ENDPOINTS.employees.list, params: query }, pageOf(employeeSchema)),
  names: async () => (await apiRequest({ url: ENDPOINTS.employees.names }, listOf(employeeNameSchema))).data,
  get: (id: string) => apiRequest({ url: ENDPOINTS.employees.detail(id) }, employeeSchema),
  create: (body: object) =>
    apiRequest({ url: ENDPOINTS.employees.list, method: "POST", data: body }, employeeSchema),
  update: (id: string, body: object) =>
    apiRequest({ url: ENDPOINTS.employees.detail(id), method: "PATCH", data: body }, employeeSchema),
};
