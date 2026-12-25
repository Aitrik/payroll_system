export const payrollKeys = {
  all: ["payroll"] as const,
  runs: ["payroll", "runs"] as const,
  ownPayslips: ["payroll", "own-payslips"] as const,
  run: (id: string) => ["payroll", "run", id] as const,
  /** Payslips get new IDs each time a draft is worked out, so the suggestion belongs to one version of it. */
  suggestedLeave: (id: string, generatedAt: string) => ["payroll", "suggested-leave", id, generatedAt] as const,
};
