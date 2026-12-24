import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { FormDialog } from "@/shared/components/form-dialog";
import { FormSection, SelectField, TextAreaField, TextField } from "@/shared/components/form-fields";
import { VM_STATUSES } from "../constants/business-options";
import { useSaveVm } from "../hooks/use-business";
import { vmFormSchema, type Vm } from "../schemas/business.schemas";
import { OwnerFields } from "./link-fields";

export function VmForm({ vm, onClose }: { vm?: Vm; onClose: () => void }) {
  const save = useSaveVm();
  const form = useForm({
    resolver: zodResolver(vmFormSchema),
    defaultValues: {
      name: vm?.name ?? "",
      status: vm?.status ?? ("running" as const),
      projectId: vm?.project?.id ?? "",
      clientId: vm?.client?.id ?? "",
      provider: vm?.provider ?? "",
      ipAddress: vm?.ipAddress ?? "",
      operatingSystem: vm?.operatingSystem ?? "",
      cpuCores: vm?.cpuCores?.toString() ?? "",
      ramGb: vm?.ramGb?.toString() ?? "",
      diskGb: vm?.diskGb?.toString() ?? "",
      renewsOn: vm?.renewsOn ?? "",
      monthlyCostRupees: vm?.monthlyCostRupees?.toString() ?? "",
      notes: vm?.notes ?? "",
    },
  });

  return (
    <FormDialog
      as="sheet"
      title={vm ? `Edit ${vm.name}` : "Add VM"}
      description="A server you rent or run. This only keeps a record; it doesn't connect to it."
      form={form}
      submitLabel={vm ? "Save changes" : "Add VM"}
      pending={save.isPending}
      error={save.error}
      onClose={onClose}
      onSubmit={(values) => save.mutate({ id: vm?.id ?? null, values }, { onSuccess: onClose })}
    >
      <FormSection title="VM">
        <TextField control={form.control} name="name" label="Name" placeholder="web-1" autoFocus />
        <SelectField control={form.control} name="status" label="Status" options={VM_STATUSES} />
        <OwnerFields control={form.control} />
      </FormSection>
      <FormSection title="Server">
        <TextField control={form.control} name="provider" label="Provider" placeholder="AWS, Azure, Hetzner…" optional />
        <TextField control={form.control} name="ipAddress" label="IP address" optional />
        <TextField control={form.control} name="operatingSystem" label="Operating system" placeholder="Ubuntu 24.04" optional />
        <TextField control={form.control} name="cpuCores" label="CPU cores" inputMode="numeric" optional />
        <TextField control={form.control} name="ramGb" label="Memory (GB)" inputMode="numeric" optional />
        <TextField control={form.control} name="diskGb" label="Disk (GB)" inputMode="numeric" optional />
      </FormSection>
      <FormSection title="Cost">
        <TextField control={form.control} name="monthlyCostRupees" label="Cost a month" prefix="₹" inputMode="decimal" optional />
        <TextField control={form.control} name="renewsOn" label="Renews on" type="date" hint="Leave empty if it's billed monthly." optional />
      </FormSection>
      <TextAreaField control={form.control} name="notes" label="Notes" hint="Don't keep passwords or keys here." optional />
    </FormDialog>
  );
}
