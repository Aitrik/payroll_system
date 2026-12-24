export const salaryKeys = {
  all: ["salary"] as const,
  components: ["salary", "components"] as const,
  structures: ["salary", "structures"] as const,
  assignments: ["salary", "assignments"] as const,
  // Under "employees", so adding or editing an employee refreshes it too.
  employeeOptions: ["employees", "options"] as const,
};
