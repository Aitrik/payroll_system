import {
  Banknote,
  Building2,
  CalendarCheck,
  CalendarDays,
  FileText,
  FolderKanban,
  Globe,
  Handshake,
  KeyRound,
  Layers,
  LayoutDashboard,
  ListChecks,
  Server,
  Settings,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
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
      { label: "Attendance", to: ROUTES.attendance, icon: CalendarCheck },
      { label: "Payroll", to: ROUTES.payroll, icon: Banknote },
      { label: "My attendance", to: ROUTES.ownAttendance, icon: CalendarDays },
      { label: "My payslips", to: ROUTES.payslips, icon: FileText },
      { label: "Salary structure", to: ROUTES.salaryStructure, icon: Layers },
    ],
  },
  {
    title: "Business",
    items: [
      { label: "Clients", to: ROUTES.clients, icon: Handshake },
      { label: "Projects", to: ROUTES.projects, icon: FolderKanban },
      { label: "Domains", to: ROUTES.domains, icon: Globe },
      { label: "VMs", to: ROUTES.vms, icon: Server },
    ],
  },
  {
    title: "Administration",
    items: [
      { label: "Masters", to: ROUTES.masters, icon: ListChecks },
      { label: "Portal users", to: ROUTES.users, icon: ShieldCheck },
      { label: "Roles", to: ROUTES.roles, icon: KeyRound },
      { label: "Settings", to: ROUTES.settings, icon: Settings },
    ],
  },
];
