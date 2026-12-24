import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm, type Control } from "react-hook-form";
import type { z } from "zod";
import { SalaryFields, useSalaryStructures } from "@/features/salary-structure";
import { FormDialog } from "@/shared/components/form-dialog";
import { FormSection, PasswordField, TextField } from "@/shared/components/form-fields";
import { useCreateEmployee } from "../hooks/use-employees";
import { newEmployeeSchema, type editEmployeeSchema } from "../schemas/employee.schemas";
import { JobFields, PersonalFields, profileDefaults, StatutoryFields } from "./employee-profile-fields";

export function AddEmployeeSheet({ onClose }: { onClose: () => void }) {
  const create = useCreateEmployee();
  const { data: structures = [] } = useSalaryStructures();
  const form = useForm({
    resolver: zodResolver(newEmployeeSchema),
    defaultValues: {
      ...profileDefaults(),
      workEmail: "",
      password: "",
      salaryStructureId: "",
      annualCtcRupees: "",
      monthlyBasicRupees: "",
      pfApplicable: false,
    },
  });
  // The structures can arrive after the form opens. A choice already made is kept.
  const defaultStructureId = structures.find((s) => s.isActive && s.isDefault)?.id;
  const { setValue, getFieldState } = form;
  useEffect(() => {
    if (defaultStructureId && !getFieldState("salaryStructureId").isDirty) setValue("salaryStructureId", defaultStructureId);
  }, [defaultStructureId, setValue, getFieldState]);

  // The shared sections use only the fields that both forms have.
  const profile = form.control as unknown as Control<z.input<typeof editEmployeeSchema>, unknown, unknown>;

  return (
    <FormDialog
      as="sheet"
      title="Add employee"
      description="They also get a portal account with this work email and password."
      form={form}
      submitLabel="Add employee"
      pending={create.isPending}
      error={create.error}
      onClose={onClose}
      onSubmit={(values) => create.mutate(values, { onSuccess: onClose })}
    >
      <FormSection title="Name and sign-in">
        <TextField control={form.control} name="firstName" label="First name" autoFocus />
        <TextField control={form.control} name="lastName" label="Last name" />
        <TextField control={form.control} name="workEmail" label="Work email" type="email" autoComplete="off" />
        <PasswordField
          control={form.control}
          name="password"
          label="First password"
          hint="At least 8 characters."
          autoComplete="new-password"
        />
      </FormSection>
      <JobFields control={profile} />
      <FormSection title="Salary">
        <SalaryFields control={form.control} optional />
      </FormSection>
      <PersonalFields control={profile} />
      <StatutoryFields control={profile} />
    </FormDialog>
  );
}
