import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useCan } from "@/features/auth";
import { DetailList } from "@/shared/components/detail-list";
import { FormDialog } from "@/shared/components/form-dialog";
import { SelectField, TextField } from "@/shared/components/form-fields";
import { Panel } from "@/shared/components/panel";
import { ErrorState } from "@/shared/components/states";
import { Button } from "@/shared/components/ui/button";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { formatRupees } from "@/shared/utils/format";
import { currentPeriod, financialYearOf } from "@/shared/utils/period";
import type { TaxTarget } from "../api/deductions.api";
import { useDeductionSettings, useEmployeeTax, useSaveEmployeeTax } from "../hooks/use-deductions";
import { taxFormSchema, type EmployeeTax } from "../schemas/deduction.schemas";

const METHODS = [
  { value: "automatic", label: "Work it out (new tax regime)" },
  { value: "fixed", label: "Fixed amount each month" },
  { value: "none", label: "Don't deduct" },
];

export function EmployeeTaxPanel({ employeeId, name }: { employeeId: string; name: string }) {
  const target = { employeeId, financialYear: financialYearOf(currentPeriod()) };
  const settings = useDeductionSettings();
  const { data: tax, error, refetch } = useEmployeeTax(target);
  const [editing, setEditing] = useState(false);
  const canEdit = useCan()("salaries.manage");

  return (
    <Panel
      title={`Income tax (TDS), ${target.financialYear}`}
      actions={
        tax &&
        canEdit && (
          <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
            Edit
          </Button>
        )
      }
    >
      {error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : !tax ? (
        <Skeleton className="h-16 w-full" />
      ) : (
        <div className="space-y-4">
          {settings.data && !settings.data.tdsEnabled && (
            <p className="text-muted-foreground text-sm">Income tax is off for this company. An admin can turn it on under Settings.</p>
          )}
          <DetailList
            items={[
              { label: "How", value: METHODS.find((m) => m.value === tax.method)?.label },
              ...(tax.method === "fixed" ? [{ label: "Each month", value: formatRupees(tax.fixedMonthlyRupees) }] : []),
              { label: "Other taxable salary this year", value: tax.isSet ? formatRupees(tax.earlierIncomeRupees) : "Not entered" },
              { label: "Tax already deducted from it", value: tax.isSet ? formatRupees(tax.earlierTdsRupees) : "Not entered" },
            ]}
          />
        </div>
      )}
      {editing && tax && <TaxDialog target={target} name={name} tax={tax} onClose={() => setEditing(false)} />}
    </Panel>
  );
}

const amountText = (rupees: number) => (rupees > 0 ? String(rupees) : "");

function TaxDialog({ target, name, tax, onClose }: { target: TaxTarget; name: string; tax: EmployeeTax; onClose: () => void }) {
  const save = useSaveEmployeeTax();
  const form = useForm({
    resolver: zodResolver(taxFormSchema),
    defaultValues: {
      method: tax.method,
      fixedMonthlyRupees: amountText(tax.fixedMonthlyRupees),
      earlierIncomeRupees: amountText(tax.earlierIncomeRupees),
      earlierTdsRupees: amountText(tax.earlierTdsRupees),
    },
  });
  return (
    <FormDialog
      title={`Income tax for ${name}`}
      description={`Financial year ${target.financialYear}, April to March.`}
      form={form}
      submitLabel="Save"
      pending={save.isPending}
      error={save.error}
      onClose={onClose}
      onSubmit={(values) => save.mutate({ target, values }, { onSuccess: onClose })}
    >
      <SelectField
        control={form.control}
        name="method"
        label="How to work it out"
        options={METHODS}
        hint="For someone on the old tax regime, ask your accountant for the amount and choose the fixed one."
      />
      {form.watch("method") === "fixed" && (
        <TextField control={form.control} name="fixedMonthlyRupees" label="Amount each month" prefix="₹" inputMode="decimal" />
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField control={form.control} name="earlierIncomeRupees" label="Other taxable salary this year" prefix="₹" inputMode="decimal" optional />
        <TextField control={form.control} name="earlierTdsRupees" label="Tax already deducted from it" prefix="₹" inputMode="decimal" optional />
      </div>
      <p className="text-muted-foreground text-[13px]">
        Enter salary since April that isn't in this app's payrolls: months before you started using it, or an earlier employer. Leave it empty if there is none.
      </p>
    </FormDialog>
  );
}
