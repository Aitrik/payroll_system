import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { FormDialog } from "@/shared/components/form-dialog";
import { SelectField, TextField } from "@/shared/components/form-fields";
import { CALCULATION_HINTS, CALCULATION_LABELS, CALCULATIONS_BY_TYPE, hasOwnValue } from "../constants/calculation-types";
import { useSaveComponent } from "../hooks/use-salary";
import { componentFormSchema, type SalaryComponent } from "../schemas/salary.schemas";

interface ComponentDialogProps {
  component: SalaryComponent | null;
  nextOrder: number;
  onClose: () => void;
}

const TYPES = [
  { value: "earning", label: "Earning" },
  { value: "deduction", label: "Deduction" },
];

export function ComponentDialog({ component, nextOrder, onClose }: ComponentDialogProps) {
  const save = useSaveComponent();
  const form = useForm({
    resolver: zodResolver(componentFormSchema),
    defaultValues: {
      name: component?.name ?? "",
      code: component?.code ?? "",
      type: component?.type ?? ("earning" as const),
      calculationType: component?.calculationType ?? ("pct_of_ctc" as const),
      defaultValue: component ? String(component.defaultValue) : "",
    },
  });
  const type = form.watch("type");
  const calculation = form.watch("calculationType");

  // Keep an existing unsupported choice visible, so it can be noticed and changed.
  const calculations = CALCULATIONS_BY_TYPE[type].includes(calculation)
    ? CALCULATIONS_BY_TYPE[type]
    : [...CALCULATIONS_BY_TYPE[type], calculation];

  return (
    <FormDialog
      title={component ? "Edit component" : "Add component"}
      description="One line of a payslip, such as Basic, HRA or PF."
      form={form}
      submitLabel={component ? "Save changes" : "Add component"}
      pending={save.isPending}
      error={save.error}
      onClose={onClose}
      onSubmit={(values) => {
        if (!CALCULATIONS_BY_TYPE[values.type].includes(values.calculationType)) {
          form.setError("calculationType", { message: `This isn't supported for ${values.type}s and would pay ₹0.` });
          return;
        }
        save.mutate(
          { id: component?.id ?? null, displayOrder: component?.displayOrder ?? nextOrder, values },
          { onSuccess: onClose },
        );
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField control={form.control} name="name" label="Name" placeholder="House rent allowance" />
        <TextField
          control={form.control}
          name="code"
          label="Code"
          placeholder="HRA"
          disabled={!!component}
          className="[&_input]:uppercase"
        />
        <SelectField control={form.control} name="type" label="Type" options={TYPES} />
        <SelectField
          control={form.control}
          name="calculationType"
          label="Calculated as"
          options={calculations.map((value) => ({ value, label: CALCULATION_LABELS[value] }))}
        />
        {hasOwnValue(calculation) && (
          <TextField
            control={form.control}
            name="defaultValue"
            label={calculation === "flat" ? "Amount a month" : "Percentage"}
            inputMode="decimal"
            prefix={calculation === "flat" ? "₹" : undefined}
            suffix={calculation === "flat" ? undefined : "%"}
          />
        )}
      </div>
      {CALCULATION_HINTS[calculation] && (
        <p className="bg-info-soft text-info rounded-lg px-3 py-2.5 text-sm">{CALCULATION_HINTS[calculation]}</p>
      )}
    </FormDialog>
  );
}
