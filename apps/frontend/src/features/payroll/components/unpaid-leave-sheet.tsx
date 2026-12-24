import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { FormDialog } from "@/shared/components/form-dialog";
import { TextField } from "@/shared/components/form-fields";
import { SearchInput } from "@/shared/components/search-input";
import { formatPeriod } from "@/shared/utils/period";
import { useSaveUnpaidLeave } from "../hooks/use-payroll";
import { unpaidLeaveFormSchema, type PayrollRunDetail } from "../schemas/payroll.schemas";

/** Form field names can't be plain numbers, or the form would treat them as a list. */
const fieldOf = (lineId: string) => `line${lineId}`;

export function UnpaidLeaveSheet({ run, onClose }: { run: PayrollRunDetail; onClose: () => void }) {
  const save = useSaveUnpaidLeave();
  const [search, setSearch] = useState("");
  const form = useForm({
    resolver: zodResolver(unpaidLeaveFormSchema),
    defaultValues: { days: Object.fromEntries(run.lines.map((l) => [fieldOf(l.id), l.unpaidLeaveDays ? String(l.unpaidLeaveDays) : ""])) },
  });
  const text = search.trim().toLowerCase();
  const lines = run.lines.filter((l) => `${l.employeeName} ${l.employeeCode}`.toLowerCase().includes(text));

  return (
    <FormDialog
      as="sheet"
      title="Unpaid leave"
      description={`${formatPeriod(run.period)}. Each day takes off one day's pay. Saving works out the payroll again.`}
      form={form}
      submitLabel="Save and recalculate"
      pending={save.isPending}
      error={save.error}
      onClose={onClose}
      onSubmit={({ days }) => {
        const entries = run.lines
          .map((l) => ({ lineId: l.id, days: days[fieldOf(l.id)] ?? 0, before: l.unpaidLeaveDays ?? 0 }))
          .filter((e) => e.days !== e.before)
          .map(({ lineId, days }) => ({ lineId, days }));
        if (entries.length === 0) onClose();
        else save.mutate({ id: run.id, entries }, { onSuccess: onClose });
      }}
    >
      <SearchInput value={search} onChange={setSearch} placeholder="Search name or code" />
      <div className="grid gap-4 sm:grid-cols-2">
        {lines.map((l) => (
          <TextField
            key={l.id}
            control={form.control}
            name={`days.${fieldOf(l.id)}`}
            label={`${l.employeeName} (${l.employeeCode})`}
            inputMode="decimal"
            placeholder="0"
          />
        ))}
      </div>
      {lines.length === 0 && <p className="text-muted-foreground text-sm">Nobody in this payroll matches.</p>}
      <p className="text-muted-foreground text-[13px]">Enter whole or half days, such as 2 or 1.5. Paid leave doesn't need to be entered.</p>
    </FormDialog>
  );
}
