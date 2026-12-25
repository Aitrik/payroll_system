import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useCurrentUser } from "@/features/auth";
import { formatPeriod } from "@/shared/utils/period";
import { payrollKeys } from "../queries/payroll.keys";
import type { PayrollLine, PayrollRunDetail, PayslipRun } from "../schemas/payroll.schemas";
import { payrollService } from "../service/payroll.service";

export const usePayrollRuns = (enabled = true) => useQuery({ queryKey: payrollKeys.runs, queryFn: payrollService.list, enabled });

export const usePayrollRun = (id: string | undefined) =>
  useQuery({ queryKey: payrollKeys.run(id ?? ""), queryFn: () => payrollService.get(id!), enabled: !!id });

/** Unpaid days that attendance shows for a draft. Null when the company doesn't use attendance for that month. */
export const useSuggestedLeave = ({ id, generatedAt }: PayrollRunDetail) =>
  useQuery({ queryKey: payrollKeys.suggestedLeave(id, generatedAt), queryFn: () => payrollService.suggestedLeave(id), refetchOnMount: "always" });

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

export const useMyPayslips = () => useQuery({ queryKey: payrollKeys.ownPayslips, queryFn: payrollService.ownPayslips });

/** Replaces the draft on screen with the one just worked out. */
function useDraftChange<Input>(change: (input: Input) => Promise<PayrollRunDetail>, message: string, silent = false) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    meta: { silent },
    onSuccess: (run) => {
      toast.success(message);
      queryClient.setQueryData(payrollKeys.run(run.id), run);
      return queryClient.invalidateQueries({ queryKey: payrollKeys.runs });
    },
  });
}
export const useRecalculatePayroll = () => useDraftChange(payrollService.recalculate, "Payroll worked out again");
export const useSaveUnpaidLeave = () => useDraftChange(payrollService.saveUnpaidLeave, "Unpaid leave saved", true);

export const useSaveAdjustments = () => useDraftChange(payrollService.saveAdjustments, "Bonuses and deductions saved", true);

export function useConfirmPayroll() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: payrollService.confirm,
    onSuccess: (run) => {
      toast.success(`Payroll for ${formatPeriod(run.period)} is confirmed`, { description: "Employees can now see their payslips." });
      return queryClient.invalidateQueries({ queryKey: payrollKeys.all });
    },
  });
}

export function useReopenPayroll() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: payrollService.reopen,
    meta: { silent: true },
    onSuccess: (run) => {
      toast.success(`Payroll for ${formatPeriod(run.period)} is a draft again`);
      return queryClient.invalidateQueries({ queryKey: payrollKeys.all });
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
  const { companyLogo, companyAddress } = useCurrentUser();
  return useMutation({
    mutationFn: async ({ run, lines }: { run: PayslipRun; lines: PayrollLine[] }) => {
      // The PDF library is large, so it loads only when it's needed.
      const { downloadPayslips } = await import("../service/payslip-pdf");
      await downloadPayslips(run, lines, { logo: companyLogo, address: companyAddress });
    },
  });
}
