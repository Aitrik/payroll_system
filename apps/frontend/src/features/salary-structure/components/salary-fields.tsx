import { useWatch, type Control, type FieldValues } from "react-hook-form";
import { SelectField, SwitchField, TextField } from "@/shared/components/form-fields";
import { formatRupees } from "@/shared/utils/format";
import { BASIC_ONLY, PF_CEILING_RUPEES } from "../constants/pay-options";
import { useSalaryStructures } from "../hooks/use-salary";
import type { SalaryInput } from "../schemas/salary.schemas";
import { structureHasPf } from "../service/salary.service";

interface SalaryFieldsProps<T extends SalaryInput & FieldValues, O> {
  control: Control<T, unknown, O>;
  optional?: boolean;
}

/** How someone is paid: a structure with a yearly CTC, or only a monthly Basic. Works in any form with these fields. */
export function SalaryFields<T extends SalaryInput & FieldValues, O>({ control: formControl, optional }: SalaryFieldsProps<T, O>) {
  const control = formControl as unknown as Control<SalaryInput>;
  const { data: structures = [] } = useSalaryStructures();
  const [choice, basic, pf] = useWatch({ control, name: ["salaryStructureId", "monthlyBasicRupees", "pfApplicable"] });
  const mayNeedPf = !pf && Number(basic) > 0 && Number(basic) <= PF_CEILING_RUPEES;

  return (
    <>
      <SelectField
        control={control}
        name="salaryStructureId"
        label="Paid by"
        placeholder="Choose how they're paid"
        optional={optional}
        className="sm:col-span-2"
        options={[
          { value: BASIC_ONLY, label: "Basic only · no CTC" },
          ...structures
            .filter((s) => s.isActive)
            .map((s) => ({ value: s.id, label: `${s.name} · ${structureHasPf(s) ? "PF" : "No PF"}` })),
        ]}
        hint={choice ? undefined : "Basic only is a fixed monthly amount. A structure splits a yearly CTC."}
      />
      {choice === BASIC_ONLY ? (
        <>
          <TextField control={control} name="monthlyBasicRupees" label="Basic a month" prefix="₹" inputMode="decimal" />
          <SwitchField
            control={control}
            name="pfApplicable"
            label="Deduct PF"
            hint={`12% of Basic, up to ${formatRupees(PF_CEILING_RUPEES * 0.12)} a month.`}
            className="sm:col-span-2"
          />
          {mayNeedPf && (
            <p className="bg-warning-soft text-warning rounded-lg px-3 py-2.5 text-sm sm:col-span-2">
              If your company is registered for PF, people with a Basic up to {formatRupees(PF_CEILING_RUPEES)} usually must have it.
              Check with your PF consultant.
            </p>
          )}
        </>
      ) : (
        choice && <TextField control={control} name="annualCtcRupees" label="Yearly CTC" prefix="₹" inputMode="numeric" />
      )}
    </>
  );
}
