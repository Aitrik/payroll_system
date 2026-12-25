import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useStateOptions } from "@/features/deductions";
import { FormDialog } from "@/shared/components/form-dialog";
import { SelectField, SwitchField, TextField } from "@/shared/components/form-fields";
import { useSaveMaster } from "../hooks/use-masters";
import {
  designationFormSchema,
  holidayFormSchema,
  leaveTypeFormSchema,
  workLocationFormSchema,
  type Designation,
  type Holiday,
  type LeaveType,
  type WorkLocation,
} from "../schemas/masters.schemas";

interface FormProps<T> {
  /** Leave out to add a new one. */
  record?: T;
  onSaved?: (saved: { name: string }) => void;
  onClose: () => void;
}

export function DesignationForm({ record, onSaved, onClose }: FormProps<Designation>) {
  const save = useSaveMaster("designations");
  const form = useForm({ resolver: zodResolver(designationFormSchema), defaultValues: { name: record?.name ?? "" } });
  return (
    <FormDialog
      title={record ? `Rename ${record.name}` : "Add designation"}
      description={record ? "Its employees get the new name too. Payslips already generated keep the old one." : "You can then choose it for employees."}
      form={form}
      submitLabel={record ? "Save name" : "Add designation"}
      pending={save.isPending}
      error={save.error}
      onClose={onClose}
      onSubmit={(values) =>
        save.mutate({ id: record?.id ?? null, values }, { onSuccess: (saved) => { onSaved?.(saved); onClose(); } })
      }
    >
      <TextField control={form.control} name="name" label="Name" placeholder="For example, Accountant" autoFocus />
    </FormDialog>
  );
}

export function WorkLocationForm({ record, onSaved, onClose }: FormProps<WorkLocation>) {
  const save = useSaveMaster("workLocations");
  const { options, sameAsCompany } = useStateOptions();
  const form = useForm({ resolver: zodResolver(workLocationFormSchema), defaultValues: { name: record?.name ?? "", state: record?.state ?? "" } });
  return (
    <FormDialog
      title={record ? `Edit ${record.name}` : "Add work location"}
      description="An office, a client's site, or Remote."
      form={form}
      submitLabel={record ? "Save changes" : "Add work location"}
      pending={save.isPending}
      error={save.error}
      onClose={onClose}
      onSubmit={(values) =>
        save.mutate({ id: record?.id ?? null, values }, { onSuccess: (saved) => { onSaved?.(saved); onClose(); } })
      }
    >
      <TextField control={form.control} name="name" label="Name" placeholder="For example, Kolkata office" autoFocus />
      <SelectField
        control={form.control}
        name="state"
        label="Professional tax state"
        noneLabel={sameAsCompany}
        placeholder={sameAsCompany}
        options={options}
        hint="Payroll uses this for everyone who works here. Recalculate any draft payroll after changing it."
      />
    </FormDialog>
  );
}

export function HolidayForm({ record, onClose }: FormProps<Holiday>) {
  const save = useSaveMaster("holidays");
  const form = useForm({ resolver: zodResolver(holidayFormSchema), defaultValues: { name: record?.name ?? "", date: record?.date ?? "" } });
  return (
    <FormDialog
      title={record ? `Edit ${record.name}` : "Add holiday"}
      description="A paid day off for everyone."
      form={form}
      submitLabel={record ? "Save changes" : "Add holiday"}
      pending={save.isPending}
      error={save.error}
      onClose={onClose}
      onSubmit={(values) => save.mutate({ id: record?.id ?? null, values }, { onSuccess: onClose })}
    >
      <TextField control={form.control} name="name" label="Name" placeholder="For example, Diwali" autoFocus />
      <TextField control={form.control} name="date" label="Date" type="date" />
    </FormDialog>
  );
}

export function LeaveTypeForm({ record, onClose }: FormProps<LeaveType>) {
  const save = useSaveMaster("leaveTypes");
  const form = useForm({
    resolver: zodResolver(leaveTypeFormSchema),
    defaultValues: { name: record?.name ?? "", code: record?.code ?? "", paid: record?.paid ?? true },
  });
  return (
    <FormDialog
      title={record ? `Edit ${record.name}` : "Add leave type"}
      description="Chosen when you enter someone's leave in attendance."
      form={form}
      submitLabel={record ? "Save changes" : "Add leave type"}
      pending={save.isPending}
      error={save.error}
      onClose={onClose}
      onSubmit={(values) => save.mutate({ id: record?.id ?? null, values }, { onSuccess: onClose })}
    >
      <TextField control={form.control} name="name" label="Name" placeholder="For example, Casual leave" autoFocus />
      <TextField control={form.control} name="code" label="Short code" placeholder="CL" maxLength={4} hint="Shown in the month view." className="[&_input]:uppercase" />
      <SwitchField control={form.control} name="paid" label="Paid" hint="Days of unpaid leave are suggested as unpaid when you prepare payroll." />
    </FormDialog>
  );
}
