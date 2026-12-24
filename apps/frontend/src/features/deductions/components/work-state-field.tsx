import type { Control, FieldValues, Path } from "react-hook-form";
import { SelectField } from "@/shared/components/form-fields";
import { useDeductionSettings } from "../hooks/use-deductions";

/** For someone who works in another state than the company's. */
export function WorkStateField<T extends FieldValues, TOutput>({ control, name }: { control: Control<T, unknown, TOutput>; name: Path<T> }) {
  const { data } = useDeductionSettings();
  const states = data?.states ?? [];
  const company = states.find((s) => s.code === data?.professionalTaxState)?.name;
  return (
    <SelectField
      control={control}
      name={name}
      label="Professional tax state"
      noneLabel={company ? `Same as company (${company})` : "Same as company"}
      placeholder={company ? `Same as company (${company})` : "Same as company"}
      options={[...states.map((s) => ({ value: s.code, label: s.name })), { value: "NONE", label: "No professional tax" }]}
    />
  );
}
