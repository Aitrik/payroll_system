import type { CurrentSalary } from "@/features/salary-structure";
import { StatusBadge } from "@/shared/components/status-badge";
import { EMPLOYEE_STATUSES, labelOf, STATUS_TONES } from "../constants/employee-options";
import type { Employee } from "../schemas/employee.schemas";

export function EmployeeStatusBadge({ status }: { status: Employee["status"] }) {
  return <StatusBadge tone={STATUS_TONES[status]}>{labelOf(EMPLOYEE_STATUSES, status)}</StatusBadge>;
}

export function PfBadge({ salary }: { salary: CurrentSalary | undefined }) {
  if (!salary) return <StatusBadge tone="warning">No salary set</StatusBadge>;
  return salary.hasPf ? <StatusBadge tone="info">PF</StatusBadge> : <StatusBadge tone="secondary">No PF</StatusBadge>;
}
