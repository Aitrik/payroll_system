import type { Permission } from "@payroll/shared";
import type { Role } from "../schemas/role.schemas";

/** Every permission a role can have, in the order the form shows them. */
export const PERMISSION_GROUPS: { title: string; items: { value: Permission; label: string; hint?: string }[] }[] = [
  {
    title: "People",
    items: [
      { value: "employees.view", label: "See employees", hint: "Also their phone, address and birth date, but no salaries. PAN, PF and ESI numbers show only the last characters." },
      { value: "employees.manage", label: "Add and edit employees", hint: "Shows PAN, PF and ESI numbers in full." },
      { value: "logins.manage", label: "Reset employees' passwords", hint: "Also turn their logins on and off." },
    ],
  },
  {
    title: "Salaries and payroll",
    items: [
      { value: "salaries.view", label: "See salaries" },
      { value: "salaries.manage", label: "Set salaries", hint: "Also salary structures and income tax details." },
      { value: "payroll.prepare", label: "Prepare payroll", hint: "Run a month and enter unpaid leave, bonuses and deductions. Shows everyone's pay." },
      { value: "payroll.confirm", label: "Confirm and reopen payroll", hint: "Makes payslips final. Shows everyone's pay." },
    ],
  },
  {
    title: "Attendance",
    items: [
      { value: "attendance.view", label: "See everyone's attendance" },
      { value: "attendance.manage", label: "Correct attendance and enter leave" },
    ],
  },
  {
    title: "Client work",
    items: [
      { value: "business.view", label: "See clients, projects, domains and VMs" },
      { value: "business.manage", label: "Add and edit them" },
    ],
  },
  {
    title: "Setup",
    items: [
      { value: "masters.manage", label: "Change departments and masters", hint: "Designations, work locations, holidays, leave types and employee codes." },
      { value: "settings.manage", label: "Change company settings", hint: "Logo, address and which taxes payroll deducts." },
    ],
  },
];

const ALL = PERMISSION_GROUPS.flatMap((g) => g.items);

export function describeRole({ kind, permissions }: Role): string {
  if (kind === "admin") return "Everything, including roles and logins";
  if (kind === "employee") return "Only their own payslips and attendance";
  return ALL.filter((p) => permissions.includes(p.value)).map((p) => p.label).join(", ");
}
