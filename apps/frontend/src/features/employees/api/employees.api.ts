import { apiRequest, ENDPOINTS, pageOf, type PageQuery } from "@/shared/api";
import { employeeSchema } from "../schemas/employee.schemas";

export interface EmployeeQuery extends PageQuery {
  search?: string;
  status?: string;
  department?: string;
}

export const employeesApi = {
  list: (query: EmployeeQuery) =>
    apiRequest({ url: ENDPOINTS.employees.list, params: query }, pageOf(employeeSchema)),
  get: (id: string) => apiRequest({ url: ENDPOINTS.employees.detail(id) }, employeeSchema),
  create: (body: object) =>
    apiRequest({ url: ENDPOINTS.employees.list, method: "POST", data: body }, employeeSchema),
  update: (id: string, body: object) =>
    apiRequest({ url: ENDPOINTS.employees.detail(id), method: "PATCH", data: body }, employeeSchema),
};
