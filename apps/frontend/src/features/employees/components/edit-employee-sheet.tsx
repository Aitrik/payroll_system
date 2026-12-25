import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { FormDialog } from "@/shared/components/form-dialog";
import { FormSection, TextField } from "@/shared/components/form-fields";
import { useUpdateEmployee } from "../hooks/use-employees";
import { editEmployeeSchema, type Employee } from "../schemas/employee.schemas";
import { JobFields, PersonalFields, profileDefaults, StatutoryFields } from "./employee-profile-fields";

export function EditEmployeeSheet({ employee, onClose }: { employee: Employee; onClose: () => void }) {
  const update = useUpdateEmployee();
  const form = useForm({ resolver: zodResolver(editEmployeeSchema), defaultValues: profileDefaults(employee) });

  return (
    <FormDialog
      as="sheet"
      title={`Edit ${employee.name}`}
      description={`${employee.employeeCode}. To change pay or PF, use "Set salary" instead.`}
      form={form}
      submitLabel="Save changes"
      pending={update.isPending}
      error={update.error}
      onClose={onClose}
      onSubmit={(values) => update.mutate({ id: employee.id, values }, { onSuccess: onClose })}
    >
      <FormSection title="Name">
        <TextField control={form.control} name="firstName" label="First name" />
        <TextField control={form.control} name="lastName" label="Last name" />
      </FormSection>
      <JobFields control={form.control}>
        <TextField
          control={form.control}
          name="employeeCode"
          label="Employee code"
          hint="Payslips already generated keep the old one."
          maxLength={30}
        />
        <TextField
          control={form.control}
          name="dateOfLeaving"
          label="Last working day"
          type="date"
          hint="When they leave. Payroll pays them up to this day and then stops."
          optional
        />
      </JobFields>
      <PersonalFields control={form.control} />
      <StatutoryFields control={form.control} />
    </FormDialog>
  );
}
