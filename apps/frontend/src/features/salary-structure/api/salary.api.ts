import { z } from "zod";
import { apiRequest, ENDPOINTS, listOf, pageOf, type PageQuery } from "@/shared/api";
import { assignmentSchema, componentSchema, employeeOptionSchema, structureSchema } from "../schemas/salary.schemas";

const paths = ENDPOINTS.salary;

export const salaryApi = {
  components: () => apiRequest({ url: paths.components }, listOf(componentSchema)),
  saveComponent: (id: string | null, body: object) =>
    apiRequest(
      { url: id ? paths.component(id) : paths.components, method: id ? "PUT" : "POST", data: body },
      z.object({ data: componentSchema }),
    ),
  structures: () => apiRequest({ url: paths.structures }, listOf(structureSchema)),
  saveStructure: (id: string | null, body: object) =>
    apiRequest(
      { url: id ? paths.structure(id) : paths.structures, method: id ? "PUT" : "POST", data: body },
      z.object({ data: structureSchema }),
    ),
  assignments: () => apiRequest({ url: paths.assignments }, listOf(assignmentSchema)),
  assign: (body: object) => apiRequest({ url: paths.assignments, method: "POST", data: body }, z.unknown()),
  employeeOptions: (query: PageQuery) =>
    apiRequest({ url: ENDPOINTS.employees.list, params: query }, pageOf(employeeOptionSchema)),
};
