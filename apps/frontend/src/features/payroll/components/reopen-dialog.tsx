import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { FormDialog } from "@/shared/components/form-dialog";
import { TextField } from "@/shared/components/form-fields";
import { formatPeriod } from "@/shared/utils/period";
import { useReopenPayroll } from "../hooks/use-payroll";
import { reopenFormSchema, type PayrollRun } from "../schemas/payroll.schemas";

export function ReopenDialog({ run, onClose }: { run: PayrollRun; onClose: () => void }) {
  const reopen = useReopenPayroll();
  const form = useForm({ resolver: zodResolver(reopenFormSchema), defaultValues: { reason: "" } });
  return (
    <FormDialog
      title={`Reopen payroll for ${formatPeriod(run.period)}?`}
      description="It becomes a draft again, and employees can't see its payslips until you confirm it. Your name and the reason are recorded."
      form={form}
      submitLabel="Reopen"
      pending={reopen.isPending}
      error={reopen.error}
      onClose={onClose}
      onSubmit={({ reason }) => reopen.mutate({ id: run.id, reason }, { onSuccess: onClose })}
    >
      <TextField control={form.control} name="reason" label="Reason" placeholder="For example, wrong basic pay for one person" autoFocus />
    </FormDialog>
  );
}
