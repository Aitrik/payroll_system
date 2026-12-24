export const payrollKeys = {
  all: ["payroll"] as const,
  runs: ["payroll", "runs"] as const,
  ownPayslips: ["payroll", "own-payslips"] as const,
  run: (id: string) => ["payroll", "run", id] as const,
};
