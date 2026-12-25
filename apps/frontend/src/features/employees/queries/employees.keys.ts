import type { EmployeeQuery } from "../api/employees.api";

export const employeeKeys = {
  all: ["employees"] as const,
  list: (query: EmployeeQuery) => ["employees", "list", query] as const,
  everyone: ["employees", "everyone"] as const,
  names: ["employees", "names"] as const,
  detail: (id: string) => ["employees", "detail", id] as const,
};
