import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { FormDialog } from "@/shared/components/form-dialog";
import { SelectField, TextField } from "@/shared/components/form-fields";
import { todayIso } from "@/shared/utils/format";
import { useAssignSalary, useCurrentSalaries, useEmployeeOptions, useSalaryStructures } from "../hooks/use-salary";
import { assignFormSchema } from "../schemas/salary.schemas";
import { salaryDefaults } from "../service/salary.service";
import { SalaryFields } from "./salary-fields";

interface AssignSalaryDialogProps {
  /** Leave out to choose the employee in the dialog. */
  employee?: { id: string; name: string; annualCtcRupees: number | null; basicSalaryRupees: number | null };
  /** A structure's ID or BASIC_ONLY, to start on it whatever the employee has now. */
  salaryStructureId?: string;
  onClose: () => void;
}

export function AssignSalaryDialog({ employee, salaryStructureId, onClose }: AssignSalaryDialogProps) {
  const assign = useAssignSalary();
  const { data: structures = [] } = useSalaryStructures();
  const { data: employees = [] } = useEmployeeOptions(!employee);
  const { data: salaries } = useCurrentSalaries();
  const defaultStructureId = salaryStructureId ?? structures.find((s) => s.isDefault)?.id;

  const form = useForm({
    resolver: zodResolver(assignFormSchema),
    defaultValues: {
      ...salaryDefaults(employee && salaries?.get(employee.id)?.assignment, employee, defaultStructureId),
      employeeId: employee?.id ?? "",
      effectiveFrom: todayIso(),
    },
  });

  const chooseEmployee = (id: string) => {
    const salary = salaryDefaults(salaries?.get(id)?.assignment, employees.find((e) => e.id === id), defaultStructureId);
    form.reset({
      ...form.getValues(),
      ...salary,
      employeeId: id,
      ...(salaryStructureId && { salaryStructureId }),
    });
  };

  return (
    <FormDialog
      title={employee ? `Set salary for ${employee.name}` : "Assign salary"}
      description="The previous salary ends the day before the start date."
      form={form}
      submitLabel="Save salary"
      pending={assign.isPending}
      error={assign.error}
      onClose={onClose}
      onSubmit={(values) => assign.mutate(values, { onSuccess: onClose })}
    >
      {!employee && (
        <SelectField
          control={form.control}
          name="employeeId"
          label="Employee"
          placeholder="Choose an employee"
          options={employees.map((e) => ({ value: e.id, label: `${e.name} (${e.employeeCode})` }))}
          onChoose={chooseEmployee}
        />
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <SalaryFields control={form.control} />
        <TextField control={form.control} name="effectiveFrom" label="Starts on" type="date" />
      </div>
    </FormDialog>
  );
}
