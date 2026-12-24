import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { formatPeriod } from "@/shared/utils/period";
import { payrollKeys } from "../queries/payroll.keys";
import type { PayrollLine, PayrollRunDetail } from "../schemas/payroll.schemas";
import { payrollService } from "../service/payroll.service";

export const usePayrollRuns = () => useQuery({ queryKey: payrollKeys.runs, queryFn: payrollService.list });

export const usePayrollRun = (id: string | undefined) =>
  useQuery({ queryKey: payrollKeys.run(id ?? ""), queryFn: () => payrollService.get(id!), enabled: !!id });

export function useGeneratePayroll() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: payrollService.generate,
    meta: { silent: true },
    onSuccess: (run) => {
      toast.success(`Payroll for ${formatPeriod(run.period)} is ready`);
      queryClient.setQueryData(payrollKeys.run(run.id), run);
      return queryClient.invalidateQueries({ queryKey: payrollKeys.runs });
    },
  });
}

export function useDeletePayroll() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: payrollService.remove,
    onSuccess: (_result, id) => {
      toast.success("Payroll run deleted");
      queryClient.removeQueries({ queryKey: payrollKeys.run(id) });
      return queryClient.invalidateQueries({ queryKey: payrollKeys.runs });
    },
  });
}

export function useDownloadPayslips() {
  return useMutation({
    mutationFn: async ({ run, lines }: { run: PayrollRunDetail; lines: PayrollLine[] }) => {
      // The PDF library is large, so it loads only when it's needed.
      const { downloadPayslips } = await import("../service/payslip-pdf");
      downloadPayslips(run, lines);
    },
  });
}
