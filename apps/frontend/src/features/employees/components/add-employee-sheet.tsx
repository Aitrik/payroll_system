import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm, type Control } from "react-hook-form";
import type { z } from "zod";
import { useCan } from "@/features/auth";
import { SalaryFields, useSalaryStructures } from "@/features/salary-structure";
import { useSetup } from "@/features/masters";
import { FormDialog } from "@/shared/components/form-dialog";
import { FormSection, PasswordField, TextField } from "@/shared/components/form-fields";
import { useCreateEmployee } from "../hooks/use-employees";
import { newEmployeeSchema, type editEmployeeSchema } from "../schemas/employee.schemas";
import { JobFields, PersonalFields, profileDefaults, StatutoryFields } from "./employee-profile-fields";

interface AddEmployeeSheetProps {
  /** Someone in HR or an admin who signs in already and is now paid too. */
  login?: { id: string; name: string; email: string };
  onClose: () => void;
}

export function AddEmployeeSheet({ login, onClose }: AddEmployeeSheetProps) {
  const canSetSalary = useCan()("salaries.manage");
  const create = useCreateEmployee();
  const { data: structures = [] } = useSalaryStructures(canSetSalary);
  const { data: setup } = useSetup();
  const form = useForm({
    resolver: zodResolver(newEmployeeSchema),
    defaultValues: {
      ...profileDefaults(),
      firstName: login?.name.split(" ")[0] ?? "",
      lastName: login?.name.split(" ").slice(1).join(" ") ?? "",
      loginId: login?.id ?? "",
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
      title={login ? `Add ${login.name} as an employee` : "Add employee"}
      description={
        login
          ? `They keep signing in as ${login.email}, with the same role, and also get a salary, payslips and attendance.`
          : "They also get a portal account with this work email and password."
      }
      form={form}
      submitLabel="Add employee"
      pending={create.isPending}
      error={create.error}
      onClose={onClose}
      onSubmit={(values) => create.mutate(values, { onSuccess: onClose })}
    >
      <FormSection title={login ? "Name" : "Name and sign-in"}>
        <TextField control={form.control} name="firstName" label="First name" autoFocus />
        <TextField control={form.control} name="lastName" label="Last name" />
        {!login && (
          <>
            <TextField control={form.control} name="workEmail" label="Work email" type="email" autoComplete="off" />
            <PasswordField
              control={form.control}
              name="password"
              label="First password"
              hint="At least 8 characters."
              autoComplete="new-password"
            />
          </>
        )}
      </FormSection>
      <JobFields control={profile}>
        <TextField
          control={form.control}
          name="employeeCode"
          label="Employee code"
          hint={`Leave empty for ${setup?.nextEmployeeCode ?? "the next one"}, or type the code they already have.`}
          maxLength={30}
          optional
        />
      </JobFields>
      {canSetSalary && (
        <FormSection title="Salary">
          <SalaryFields control={form.control} optional />
        </FormSection>
      )}
      <PersonalFields control={profile} />
      <StatutoryFields control={profile} />
    </FormDialog>
  );
}
