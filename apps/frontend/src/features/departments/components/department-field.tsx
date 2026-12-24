import { useState } from "react";
import { useController, type Control, type FieldPath, type FieldPathValue, type FieldValues } from "react-hook-form";
import { SelectField } from "@/shared/components/form-fields";
import { useDepartmentOptions } from "../hooks/use-departments";
import { DepartmentDialog } from "./department-dialog";

interface DepartmentFieldProps<T extends FieldValues, TOutput> {
  control: Control<T, unknown, TOutput>;
  name: FieldPath<T>;
}

/** Chooses a department from the company's list, or adds a new one without leaving the form. */
export function DepartmentField<T extends FieldValues, TOutput>({ control, name }: DepartmentFieldProps<T, TOutput>) {
  const options = useDepartmentOptions();
  const [adding, setAdding] = useState(false);
  const { field } = useController({ control: control as unknown as Control<T>, name });

  return (
    <>
      <SelectField
        control={control}
        name={name}
        label="Department"
        optional
        noneLabel="No department"
        placeholder={options.length > 0 ? "Choose a department" : "None added yet"}
        options={options}
        hint={
          <button
            type="button"
            className="text-foreground focus-visible:ring-ring cursor-pointer rounded underline underline-offset-3 outline-none focus-visible:ring-2"
            onClick={() => setAdding(true)}
          >
            Add a new department
          </button>
        }
      />
      {adding && (
        <DepartmentDialog
          onClose={() => setAdding(false)}
          onSaved={(department) => field.onChange(department.name as FieldPathValue<T, FieldPath<T>>)}
        />
      )}
    </>
  );
}
