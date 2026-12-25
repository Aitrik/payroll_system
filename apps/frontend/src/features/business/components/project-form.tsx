import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useEmployeeNames } from "@/features/employees";
import { FormDialog } from "@/shared/components/form-dialog";
import { FormSection, SelectField, TextAreaField, TextField } from "@/shared/components/form-fields";
import { PROJECT_STATUSES } from "../constants/business-options";
import { useSaveProject } from "../hooks/use-business";
import { projectFormSchema, type Project } from "../schemas/business.schemas";
import { ClientField } from "./link-fields";

export function ProjectForm({ project, onClose }: { project?: Project; onClose: () => void }) {
  const save = useSaveProject();
  const { data: employees = [] } = useEmployeeNames();
  // Someone who has left stays visible on the projects they led.
  const leads = employees
    .filter((e) => e.status !== "terminated" || e.id === project?.lead?.id)
    .map((e) => ({ value: e.id, label: `${e.name} (${e.employeeCode})` }));
  const form = useForm({
    resolver: zodResolver(projectFormSchema),
    defaultValues: {
      name: project?.name ?? "",
      status: project?.status ?? ("active" as const),
      clientId: project?.client?.id ?? "",
      leadId: project?.lead?.id ?? "",
      startDate: project?.startDate ?? "",
      dueDate: project?.dueDate ?? "",
      notes: project?.notes ?? "",
    },
  });

  return (
    <FormDialog
      as="sheet"
      title={project ? `Edit ${project.name}` : "Add project"}
      description="Domains and VMs can then be linked to it."
      form={form}
      submitLabel={project ? "Save changes" : "Add project"}
      pending={save.isPending}
      error={save.error}
      onClose={onClose}
      onSubmit={(values) => save.mutate({ id: project?.id ?? null, values }, { onSuccess: onClose })}
    >
      <FormSection title="Project">
        <TextField control={form.control} name="name" label="Name" autoFocus />
        <SelectField control={form.control} name="status" label="Status" options={PROJECT_STATUSES} />
        <ClientField control={form.control} />
        <SelectField
          control={form.control}
          name="leadId"
          label="Project lead"
          optional
          noneLabel="No lead"
          placeholder="Choose an employee"
          options={leads}
        />
        <TextField control={form.control} name="startDate" label="Starts on" type="date" optional />
        <TextField control={form.control} name="dueDate" label="Due on" type="date" optional />
      </FormSection>
      <TextAreaField control={form.control} name="notes" label="Notes" optional />
    </FormDialog>
  );
}
