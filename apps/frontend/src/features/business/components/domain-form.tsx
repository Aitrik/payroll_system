import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { FormDialog } from "@/shared/components/form-dialog";
import { FormSection, SwitchField, TextAreaField, TextField } from "@/shared/components/form-fields";
import { useSaveDomain } from "../hooks/use-business";
import { domainFormSchema, type Domain } from "../schemas/business.schemas";
import { OwnerFields } from "./link-fields";

export function DomainForm({ domain, onClose }: { domain?: Domain; onClose: () => void }) {
  const save = useSaveDomain();
  const form = useForm({
    resolver: zodResolver(domainFormSchema),
    defaultValues: {
      name: domain?.name ?? "",
      projectId: domain?.project?.id ?? "",
      clientId: domain?.client?.id ?? "",
      registrar: domain?.registrar ?? "",
      expiresOn: domain?.expiresOn ?? "",
      autoRenew: domain?.autoRenew ?? false,
      yearlyCostRupees: domain?.yearlyCostRupees?.toString() ?? "",
      notes: domain?.notes ?? "",
    },
  });

  return (
    <FormDialog
      as="sheet"
      title={domain ? `Edit ${domain.name}` : "Add domain"}
      description="The dashboard reminds you 30 days before it expires."
      form={form}
      submitLabel={domain ? "Save changes" : "Add domain"}
      pending={save.isPending}
      error={save.error}
      onClose={onClose}
      onSubmit={(values) => save.mutate({ id: domain?.id ?? null, values }, { onSuccess: onClose })}
    >
      <FormSection title="Domain">
        <TextField control={form.control} name="name" label="Domain name" placeholder="example.com" autoFocus className="sm:col-span-2" />
        <OwnerFields control={form.control} />
      </FormSection>
      <FormSection title="Renewal">
        <TextField control={form.control} name="registrar" label="Registrar" placeholder="Where it was bought" optional />
        <TextField control={form.control} name="expiresOn" label="Expires on" type="date" optional />
        <TextField control={form.control} name="yearlyCostRupees" label="Cost a year" prefix="₹" inputMode="decimal" optional />
        <SwitchField
          control={form.control}
          name="autoRenew"
          label="Renews by itself"
          hint="You're then only reminded if the date passes. Update the date after each renewal."
          className="sm:col-span-2"
        />
      </FormSection>
      <TextAreaField control={form.control} name="notes" label="Notes" hint="Don't keep passwords here." optional />
    </FormDialog>
  );
}
