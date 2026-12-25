import type { Control, FieldPath, FieldValues } from "react-hook-form";
import { useCan } from "@/features/auth";
import { AddableSelectField } from "@/shared/components/addable-select-field";
import { useMaster } from "../hooks/use-masters";
import { DesignationForm, WorkLocationForm } from "./master-forms";

interface NameFieldProps<T extends FieldValues, TOutput> {
  control: Control<T, unknown, TOutput>;
  name: FieldPath<T>;
}

export function DesignationField<T extends FieldValues, TOutput>({ control, name }: NameFieldProps<T, TOutput>) {
  const { data = [] } = useMaster("designations");
  const canAdd = useCan()("masters.manage");
  return (
    <AddableSelectField
      control={control}
      name={name}
      label="Designation"
      noneLabel="No designation"
      names={data.map((d) => d.name)}
      renderAdd={canAdd ? (onSaved, onClose) => <DesignationForm onSaved={onSaved} onClose={onClose} /> : undefined}
    />
  );
}

export function WorkLocationField<T extends FieldValues, TOutput>({ control, name }: NameFieldProps<T, TOutput>) {
  const { data = [] } = useMaster("workLocations");
  const canAdd = useCan()("masters.manage");
  return (
    <AddableSelectField
      control={control}
      name={name}
      label="Work location"
      noneLabel="Not set (company's state)"
      names={data.map((l) => l.name)}
      hint="Its state decides professional tax."
      renderAdd={canAdd ? (onSaved, onClose) => <WorkLocationForm onSaved={onSaved} onClose={onClose} /> : undefined}
    />
  );
}
