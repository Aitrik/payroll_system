import { useState, type ReactNode } from "react";
import { useController, type Control, type FieldPath, type FieldPathValue, type FieldValues } from "react-hook-form";
import { SelectField } from "./form-fields";

interface AddableSelectFieldProps<T extends FieldValues, TOutput> {
  control: Control<T, unknown, TOutput>;
  name: FieldPath<T>;
  label: string;
  /** The names in the company's list. */
  names: string[];
  noneLabel: string;
  hint?: string;
  /** The form for a new one. Leave out for people who may not add to the list. */
  renderAdd?: (onSaved: (saved: { name: string }) => void, onClose: () => void) => ReactNode;
}

/** Chooses a name from one of the company's lists, or adds a new one without leaving the form. */
export function AddableSelectField<T extends FieldValues, TOutput>({ control, name, label, names, noneLabel, hint, renderAdd }: AddableSelectFieldProps<T, TOutput>) {
  const [adding, setAdding] = useState(false);
  const { field } = useController({ control: control as unknown as Control<T>, name });
  return (
    <>
      <SelectField
        control={control}
        name={name}
        label={label}
        optional
        noneLabel={noneLabel}
        placeholder={names.length > 0 ? `Choose a ${label.toLowerCase()}` : "None added yet"}
        options={names.map((n) => ({ value: n, label: n }))}
        hint={
          renderAdd ? (
            <button
              type="button"
              className="text-foreground focus-visible:ring-ring cursor-pointer rounded underline underline-offset-3 outline-none focus-visible:ring-2"
              onClick={() => setAdding(true)}
            >
              Add a new {label.toLowerCase()}
            </button>
          ) : (
            hint
          )
        }
      />
      {adding && renderAdd?.((saved) => field.onChange(saved.name as FieldPathValue<T, FieldPath<T>>), () => setAdding(false))}
    </>
  );
}
