import { ROUTES } from "@/config/routes";
import { RENEWAL_NOTICE_DAYS, renewalState, type Domain, type Vm } from "@/features/business";
import { missingLeavingDate, type Employee } from "@/features/employees";
import type { PayrollRun } from "@/features/payroll";
import type { CurrentSalary } from "@/features/salary-structure";
import { currentPeriod, formatPeriod } from "@/shared/utils/period";
import { onPayroll } from "./on-payroll";

export interface AttentionItem {
  title: string;
  detail: string;
  to: string;
}

const names = (people: { name: string }[]) =>
  people.slice(0, 3).map((p) => p.name).join(", ") + (people.length > 3 ? ` and ${people.length - 3} more` : "");

interface AttentionInput {
  employees: Employee[];
  /** These two are missing for people who may not see them. */
  salaries?: Map<string, CurrentSalary>;
  runs?: PayrollRun[];
  editsEmployees: boolean;
}

export function attentionItems({ employees, salaries, runs, editsEmployees }: AttentionInput, period = currentPeriod()): AttentionItem[] {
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
  if (salaries) add(people.filter((e) => !salaries.has(e.id)), "no salary set");
  if (editsEmployees) {
    add(missingLeavingDate(employees), "left with no last working day");
    add(people.filter((e) => !e.panNumber), "no PAN");
    add(people.filter((e) => !e.bankName || !e.ifscCode), "no bank details");
  }
  if (people.length > 0 && runs && !runs.some((run) => run.period === period)) {
    items.push({ title: `Payroll for ${formatPeriod(period)} hasn't been run`, detail: "Run it when the month's salaries are final.", to: ROUTES.payroll });
  }
  return items;
}

export const deductionsItem: AttentionItem = {
  title: "ESI, professional tax and income tax aren't set up",
  detail: "Choose which ones this company deducts.",
  to: ROUTES.settings,
};

/** Domains and VMs to renew: overdue first, then the next 30 days. */
export function renewalItems(domains: Domain[], vms: Vm[]): AttentionItem[] {
  const inState = (state: "overdue" | "soon") => ({
    domains: domains.filter((d) => renewalState(d.expiresOn, d.autoRenew) === state),
    vms: vms.filter((v) => v.status !== "retired" && renewalState(v.renewsOn) === state),
  });
  const overdue = inState("overdue");
  const soon = inState("soon");
  const item = (rows: { name: string }[], one: string, many: string, to: string) =>
    rows.length > 0 ? [{ title: `${rows.length} ${rows.length === 1 ? one : many}`, detail: names(rows), to }] : [];
  const notice = `within ${RENEWAL_NOTICE_DAYS} days`;
  return [
    ...item(overdue.domains, "domain is past its expiry date", "domains are past their expiry date", ROUTES.domains),
    ...item(overdue.vms, "VM is past its renewal date", "VMs are past their renewal date", ROUTES.vms),
    ...item(soon.domains, `domain expires ${notice}`, `domains expire ${notice}`, ROUTES.domains),
    ...item(soon.vms, `VM renews ${notice}`, `VMs renew ${notice}`, ROUTES.vms),
  ];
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
