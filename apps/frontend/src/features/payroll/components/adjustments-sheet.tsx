import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
import { useFieldArray, useForm } from "react-hook-form";
import { FormDialog } from "@/shared/components/form-dialog";
import { SelectField, TextField } from "@/shared/components/form-fields";
import { Button } from "@/shared/components/ui/button";
import { formatPeriod } from "@/shared/utils/period";
import { ADJUSTMENT_KINDS } from "../constants";
import { useSaveAdjustments } from "../hooks/use-payroll";
import { adjustmentsFormSchema, type PayrollRunDetail } from "../schemas/payroll.schemas";

const NEW_ITEM = { lineId: "", kind: "bonus" as const, amountRupees: "", label: "" };

export function AdjustmentsSheet({ run, onClose }: { run: PayrollRunDetail; onClose: () => void }) {
  const save = useSaveAdjustments();
  const form = useForm({
    resolver: zodResolver(adjustmentsFormSchema),
    defaultValues: {
      items: run.adjustments.length > 0
        ? run.adjustments.map((a) => ({ ...a, amountRupees: String(a.amountRupees), label: a.label ?? "" }))
        : [NEW_ITEM],
    },
  });
  const { fields, append, remove } = useFieldArray({ control: form.control, name: "items" });
  const people = run.lines.map((l) => ({ value: l.id, label: `${l.employeeName} (${l.employeeCode})` }));

  return (
    <FormDialog
      as="sheet"
      title="Bonuses and deductions"
      description={`One-off items for ${formatPeriod(run.period)} only. Saving works out the payroll again.`}
      form={form}
      submitLabel="Save and recalculate"
      pending={save.isPending}
      error={save.error}
      onClose={onClose}
      onSubmit={({ items }) => save.mutate({ id: run.id, basedOn: run.generatedAt, entries: items }, { onSuccess: onClose })}
    >
      {fields.length === 0 && <p className="text-muted-foreground text-sm">No one-off items this month.</p>}
      {fields.map((field, index) => (
        <fieldset key={field.id} className="grid gap-4 rounded-lg border p-4 sm:grid-cols-2">
          <legend className="sr-only">Item {index + 1}</legend>
          <SelectField control={form.control} name={`items.${index}.lineId`} label="Employee" options={people} placeholder="Choose a person" />
          <SelectField control={form.control} name={`items.${index}.kind`} label="Type" options={ADJUSTMENT_KINDS} />
          <TextField control={form.control} name={`items.${index}.amountRupees`} label="Amount" prefix="₹" inputMode="decimal" />
          <TextField control={form.control} name={`items.${index}.label`} label="Note on the payslip" placeholder="For example, Diwali" maxLength={60} optional />
          <div className="sm:col-span-2">
            <Button type="button" variant="ghost" size="sm" aria-label={`Remove item ${index + 1}`} onClick={() => remove(index)}>
              <Trash2 />
              Remove
            </Button>
          </div>
        </fieldset>
      ))}
      <Button type="button" variant="outline" size="sm" onClick={() => append(NEW_ITEM)}>
        <Plus />
        Add another
      </Button>
    </FormDialog>
  );
}
