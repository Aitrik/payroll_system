import { Banknote, Building2, Layers, LayoutDashboard, Settings, ShieldCheck, Users, type LucideIcon } from "lucide-react";
import { ROUTES } from "./routes";

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
}

export const NAVIGATION: { title: string; items: NavItem[] }[] = [
  {
    title: "Main menu",
    items: [
      { label: "Dashboard", to: ROUTES.dashboard, icon: LayoutDashboard },
      { label: "Departments", to: ROUTES.departments, icon: Building2 },
      { label: "Employees", to: ROUTES.employees, icon: Users },
      { label: "Payroll", to: ROUTES.payroll, icon: Banknote },
      { label: "Salary structure", to: ROUTES.salaryStructure, icon: Layers },
    ],
  },
  {
    title: "Administration",
    items: [
      { label: "Portal users", to: ROUTES.users, icon: ShieldCheck },
      { label: "Settings", to: ROUTES.settings, icon: Settings },
    ],
  },
];
