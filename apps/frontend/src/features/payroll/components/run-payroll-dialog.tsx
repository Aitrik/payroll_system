import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { FormDialog } from "@/shared/components/form-dialog";
import { SelectField } from "@/shared/components/form-fields";
import { financialYearOf, formatPeriod, MONTHS, toPeriod } from "@/shared/utils/period";
import { useGeneratePayroll } from "../hooks/use-payroll";
import { runPayrollFormSchema, type PayrollRun } from "../schemas/payroll.schemas";

interface RunPayrollDialogProps {
  runs: PayrollRun[];
  onClose: () => void;
  onCreated: (runId: string) => void;
}

export function RunPayrollDialog({ runs, onClose, onCreated }: RunPayrollDialogProps) {
  const generate = useGeneratePayroll();
  const now = new Date();
  const form = useForm({
    resolver: zodResolver(runPayrollFormSchema),
    defaultValues: { month: String(now.getMonth() + 1), year: String(now.getFullYear()) },
  });
  const period = toPeriod(Number(form.watch("year")), Number(form.watch("month")));
  const alreadyRun = runs.some((run) => run.period === period);
  const years = [1, 0, -1, -2].map((offset) => String(now.getFullYear() + offset));

  return (
    <FormDialog
      title="Run payroll"
      description="Works out pay for everyone employed in the month, from their current salary."
      form={form}
      submitLabel="Run payroll"
      pending={generate.isPending}
      error={
        generate.error ??
        (alreadyRun && `Payroll for ${formatPeriod(period)} has already been run. Delete that run first to redo it.`)
      }
      onClose={onClose}
      onSubmit={() => {
        if (alreadyRun) return;
        generate.mutate(period, {
          onSuccess: (run) => {
            onCreated(run.id);
            onClose();
          },
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField control={form.control} name="month" label="Month" options={MONTHS} />
        <SelectField control={form.control} name="year" label="Year" options={years.map((y) => ({ value: y, label: y }))} />
      </div>
      <p className="text-muted-foreground text-sm">Financial year {financialYearOf(period)}</p>
      <p className="bg-warning-soft text-warning rounded-lg px-3 py-2.5 text-sm">
        Part months aren't worked out yet: people who joined or left during the month get full pay.
      </p>
    </FormDialog>
  );
}
