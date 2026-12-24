import { ROUTES } from "@/config/routes";
import type { Employee } from "@/features/employees";
import type { PayrollRun } from "@/features/payroll";
import type { CurrentSalary } from "@/features/salary-structure";
import { currentPeriod, formatPeriod } from "@/shared/utils/period";

export interface AttentionItem {
  title: string;
  detail: string;
  to: string;
}

/** People payroll will pay: everyone who hasn't left. */
export const onPayroll = (employees: Employee[]) => employees.filter((e) => e.status !== "terminated");

const names = (people: Employee[]) =>
  people.slice(0, 3).map((p) => p.name).join(", ") + (people.length > 3 ? ` and ${people.length - 3} more` : "");

export function attentionItems(
  employees: Employee[],
  salaries: Map<string, CurrentSalary>,
  runs: PayrollRun[],
  period = currentPeriod(),
): AttentionItem[] {
  const people = onPayroll(employees);
  const items: AttentionItem[] = [];
  const add = (group: Employee[], title: string) => {
    if (group.length > 0) {
      items.push({
        title: `${group.length} ${group.length === 1 ? "employee has" : "employees have"} ${title}`,
        detail: names(group),
        to: group.length === 1 ? ROUTES.employee(group[0].id) : ROUTES.employees,
      });
    }
  };
  add(people.filter((e) => !salaries.has(e.id)), "no salary set");
  add(people.filter((e) => !e.panNumber), "no PAN");
  add(people.filter((e) => !e.bankName || !e.ifscCode), "no bank details");
  if (people.length > 0 && !runs.some((run) => run.period === period)) {
    items.push({ title: `Payroll for ${formatPeriod(period)} hasn't been run`, detail: "Run it when the month's salaries are final.", to: ROUTES.payroll });
  }
  return items;
}

/** Largest first. After six departments, the rest is added up. */
export function headcountByDepartment(employees: Employee[]): { label: string; value: number }[] {
  const counts = new Map<string, number>();
  for (const e of onPayroll(employees)) {
    const department = e.department || "No department";
    counts.set(department, (counts.get(department) ?? 0) + 1);
  }
  const sorted = [...counts].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
  const rest = sorted.slice(6).reduce((sum, d) => sum + d.value, 0);
  return rest > 0 ? [...sorted.slice(0, 6), { label: "Other departments", value: rest }] : sorted;
}
