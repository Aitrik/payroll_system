import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { FormDialog } from "@/shared/components/form-dialog";
import { TextField } from "@/shared/components/form-fields";
import { useSaveDepartment } from "../hooks/use-departments";
import { departmentFormSchema, type Department } from "../schemas/department.schemas";

interface DepartmentDialogProps {
  /** Leave out to add a new one. */
  department?: Department;
  onSaved?: (department: Department) => void;
  onClose: () => void;
}

export function DepartmentDialog({ department, onSaved, onClose }: DepartmentDialogProps) {
  const save = useSaveDepartment();
  const form = useForm({ resolver: zodResolver(departmentFormSchema), defaultValues: { name: department?.name ?? "" } });

  return (
    <FormDialog
      title={department ? `Rename ${department.name}` : "Add department"}
      description={
        department
          ? "Its employees get the new name too. Payslips already generated keep the old one."
          : "You can then choose it for employees and in filters."
      }
      form={form}
      submitLabel={department ? "Save name" : "Add department"}
      pending={save.isPending}
      error={save.error}
      onClose={onClose}
      onSubmit={({ name }) =>
        save.mutate(
          { id: department?.id ?? null, name },
          {
            onSuccess: (saved) => {
              onSaved?.(saved);
              onClose();
            },
          },
        )
      }
    >
      <TextField control={form.control} name="name" label="Name" placeholder="For example, Sales" autoFocus />
    </FormDialog>
  );
}
