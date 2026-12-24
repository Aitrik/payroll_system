import type { Tone } from "@/shared/components/status-badge";

interface Status {
  value: string;
  label: string;
  tone: Tone;
}

export const CLIENT_STATUSES = [
  { value: "lead", label: "Lead", tone: "info" },
  { value: "active", label: "Active", tone: "success" },
  { value: "inactive", label: "Inactive", tone: "secondary" },
] as const satisfies readonly Status[];

export const PROJECT_STATUSES = [
  { value: "planned", label: "Planned", tone: "info" },
  { value: "active", label: "Active", tone: "success" },
  { value: "on_hold", label: "On hold", tone: "warning" },
  { value: "completed", label: "Completed", tone: "secondary" },
] as const satisfies readonly Status[];

export const VM_STATUSES = [
  { value: "running", label: "Running", tone: "success" },
  { value: "stopped", label: "Stopped", tone: "warning" },
  { value: "retired", label: "Retired", tone: "secondary" },
] as const satisfies readonly Status[];

export type StatusOptions = readonly Status[];
export const statusOf = (options: StatusOptions, value: string): Status =>
  options.find((o) => o.value === value) ?? { value, label: value, tone: "secondary" };
