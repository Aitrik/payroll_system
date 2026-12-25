import type { Control, FieldPath, FieldValues } from "react-hook-form";
import { useCan } from "@/features/auth";
import { AddableSelectField } from "@/shared/components/addable-select-field";
import { useDepartments } from "../hooks/use-departments";
import { DepartmentDialog } from "./department-dialog";

interface DepartmentFieldProps<T extends FieldValues, TOutput> {
  control: Control<T, unknown, TOutput>;
  name: FieldPath<T>;
}

export function DepartmentField<T extends FieldValues, TOutput>({ control, name }: DepartmentFieldProps<T, TOutput>) {
  const { data = [] } = useDepartments();
  const canAdd = useCan()("masters.manage");
  return (
    <AddableSelectField
      control={control}
      name={name}
      label="Department"
      noneLabel="No department"
      names={data.map((d) => d.name)}
      renderAdd={canAdd ? (onSaved, onClose) => <DepartmentDialog onSaved={onSaved} onClose={onClose} /> : undefined}
    />
  );
}
