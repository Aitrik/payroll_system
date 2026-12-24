import { zodResolver } from "@hookform/resolvers/zod";
import { X } from "lucide-react";
import { useFieldArray, useForm } from "react-hook-form";
import { FormDialog } from "@/shared/components/form-dialog";
import { SwitchField, TextField } from "@/shared/components/form-fields";
import { StatusBadge } from "@/shared/components/status-badge";
import { Button } from "@/shared/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/components/ui/select";
import { CALCULATION_LABELS, hasOwnValue } from "../constants/calculation-types";
import { useSaveStructure } from "../hooks/use-salary";
import { structureFormSchema, type SalaryComponent, type SalaryStructure } from "../schemas/salary.schemas";

interface StructureDialogProps {
  structure: SalaryStructure | null;
  components: SalaryComponent[];
  onClose: () => void;
}

export function StructureDialog({ structure, components, onClose }: StructureDialogProps) {
  const save = useSaveStructure();
  const form = useForm({
    resolver: zodResolver(structureFormSchema),
    defaultValues: {
      name: structure?.name ?? "",
      isDefault: structure?.isDefault ?? false,
      components:
        structure?.components.map((c) => ({
          salaryComponentId: c.salaryComponentId,
          valueOverride: c.valueOverride === null ? "" : String(c.valueOverride),
        })) ?? [],
    },
  });
  const rows = useFieldArray({ control: form.control, name: "components" });
  const used = new Set(rows.fields.map((row) => row.salaryComponentId));
  const available = components.filter((c) => c.isActive && !used.has(c.id));
  const listError = form.formState.errors.components;

  return (
    <FormDialog
      as="sheet"
      title={structure ? "Edit salary structure" : "Add salary structure"}
      description="The set of components used to pay a group of employees. Leave PF out for employees without PF."
      form={form}
      submitLabel={structure ? "Save changes" : "Add structure"}
      pending={save.isPending}
      error={save.error}
      onClose={onClose}
      onSubmit={(values) => save.mutate({ id: structure?.id ?? null, values }, { onSuccess: onClose })}
    >
      <TextField control={form.control} name="name" label="Name" placeholder="Staff with PF" />
      <SwitchField control={form.control} name="isDefault" label="Default structure" hint="Chosen first when adding an employee." />

      <fieldset className="space-y-3">
        <legend className="mb-3 text-sm font-semibold">Components</legend>
        {rows.fields.map((row, index) => {
          const component = components.find((c) => c.id === row.salaryComponentId);
          if (!component) return null;
          const flat = component.calculationType === "flat";
          return (
            <div key={row.id} className="flex items-start gap-3 rounded-lg border p-3">
              <div className="min-w-0 flex-1 space-y-1">
                <p className="truncate text-sm font-medium">{component.name}</p>
                <p className="text-muted-foreground flex flex-wrap items-center gap-2 text-[13px]">
                  <StatusBadge tone={component.type === "earning" ? "success" : "danger"}>
                    {component.type === "earning" ? "Earning" : "Deduction"}
                  </StatusBadge>
                  {CALCULATION_LABELS[component.calculationType]}
                </p>
              </div>
              {hasOwnValue(component.calculationType) && (
                <TextField
                  control={form.control}
                  name={`components.${index}.valueOverride`}
                  label="Value"
                  placeholder={String(component.defaultValue)}
                  inputMode="decimal"
                  prefix={flat ? "₹" : undefined}
                  suffix={flat ? undefined : "%"}
                  className="w-32 [&_label]:sr-only"
                />
              )}
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Remove ${component.name}`}
                onClick={() => rows.remove(index)}
              >
                <X />
              </Button>
            </div>
          );
        })}
        {available.length > 0 && (
          <Select
            // Always empty, so the same box can add several components in a row.
            value=""
            onValueChange={(id) => {
              rows.append({ salaryComponentId: id, valueOverride: "" });
              form.clearErrors("components");
            }}
          >
            <SelectTrigger className="w-full" aria-label="Add a component">
              <SelectValue placeholder="Add a component" />
            </SelectTrigger>
            <SelectContent>
              {available.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name} ({CALCULATION_LABELS[c.calculationType]})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {components.length === 0 && (
          <p className="text-muted-foreground text-sm">There are no components yet. Add them in the Components tab first.</p>
        )}
        {(listError?.root?.message ?? listError?.message) && (
          <p role="alert" className="text-destructive text-sm">
            {listError?.root?.message ?? listError?.message}
          </p>
        )}
        <p className="text-muted-foreground text-[13px]">Leave a value empty to use the component's own default.</p>
      </fieldset>
    </FormDialog>
  );
}
