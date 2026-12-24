import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { FormDialog } from "@/shared/components/form-dialog";
import { FormSection, SelectField, TextAreaField, TextField } from "@/shared/components/form-fields";
import { CLIENT_STATUSES } from "../constants/business-options";
import { useSaveClient } from "../hooks/use-business";
import { clientFormSchema, type Client } from "../schemas/business.schemas";

export function ClientForm({ client, onClose }: { client?: Client; onClose: () => void }) {
  const save = useSaveClient();
  const form = useForm({
    resolver: zodResolver(clientFormSchema),
    defaultValues: {
      name: client?.name ?? "",
      status: client?.status ?? ("active" as const),
      contactName: client?.contactName ?? "",
      email: client?.email ?? "",
      phone: client?.phone ?? "",
      gstin: client?.gstin ?? "",
      notes: client?.notes ?? "",
    },
  });

  return (
    <FormDialog
      as="sheet"
      title={client ? `Edit ${client.name}` : "Add client"}
      description="A company or person you work for, or hope to."
      form={form}
      submitLabel={client ? "Save changes" : "Add client"}
      pending={save.isPending}
      error={save.error}
      onClose={onClose}
      onSubmit={(values) => save.mutate({ id: client?.id ?? null, values }, { onSuccess: onClose })}
    >
      <FormSection title="Client">
        <TextField control={form.control} name="name" label="Name" autoFocus />
        <SelectField control={form.control} name="status" label="Status" options={CLIENT_STATUSES} />
        <TextField control={form.control} name="gstin" label="GSTIN" maxLength={15} optional className="[&_input]:uppercase" />
      </FormSection>
      <FormSection title="Contact">
        <TextField control={form.control} name="contactName" label="Contact person" optional />
        <TextField control={form.control} name="email" label="Email" type="email" optional />
        <TextField control={form.control} name="phone" label="Phone" type="tel" optional />
      </FormSection>
      <TextAreaField control={form.control} name="notes" label="Notes" optional />
    </FormDialog>
  );
}
