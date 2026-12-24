import { useWatch, type Control, type FieldPath, type FieldValues } from "react-hook-form";
import { SelectField } from "@/shared/components/form-fields";
import { useClients, useProjects } from "../hooks/use-business";

interface FieldProps<T extends FieldValues, TOutput> {
  control: Control<T, unknown, TOutput>;
}

const toOptions = (rows: { id: string; name: string }[] = []) => rows.map(({ id, name }) => ({ value: id, label: name }));

export const useClientOptions = () => toOptions(useClients().data);
export const useProjectOptions = () => toOptions(useProjects().data);

export function ClientField<T extends FieldValues, TOutput>({ control }: FieldProps<T, TOutput>) {
  const options = useClientOptions();
  return (
    <SelectField
      control={control}
      name={"clientId" as FieldPath<T>}
      label="Client"
      optional
      noneLabel="No client (our own)"
      placeholder={options.length > 0 ? "Choose a client" : "None added yet"}
      options={options}
    />
  );
}

/** The project and client of a domain or VM. When the project has a client, that one is used. */
export function OwnerFields<T extends FieldValues, TOutput>({ control }: FieldProps<T, TOutput>) {
  const { data: projects } = useProjects();
  const options = toOptions(projects);
  const projectId = useWatch({ control: control as unknown as Control<T>, name: "projectId" as FieldPath<T> }) as string;
  const client = projects?.find((p) => p.id === projectId)?.client;

  return (
    <>
      <SelectField
        control={control}
        name={"projectId" as FieldPath<T>}
        label="Project"
        optional
        noneLabel="No project"
        placeholder={options.length > 0 ? "Choose a project" : "None added yet"}
        options={options}
        hint={client ? `For ${client.name}, the project's client.` : undefined}
      />
      {!client && <ClientField control={control} />}
    </>
  );
}
