import type { ColumnDef } from "@tanstack/react-table";
import type { ExcelColumn } from "@/shared/utils/excel";
import { formatRupees } from "@/shared/utils/format";
import { Muted, RenewalDate, Status } from "../components/cells";
import { useClientOptions, useProjectOptions } from "../components/link-fields";
import { ResourcePage } from "../components/resource-page";
import { VmForm } from "../components/vm-form";
import { statusOf, VM_STATUSES } from "../constants/business-options";
import { useVms } from "../hooks/use-business";
import type { Vm } from "../schemas/business.schemas";

const size = (v: Vm) =>
  [v.cpuCores && `${v.cpuCores} CPU`, v.ramGb && `${v.ramGb} GB RAM`, v.diskGb && `${v.diskGb} GB disk`].filter(Boolean).join(" · ");

const COLUMNS: ColumnDef<Vm>[] = [
  {
    accessorKey: "name",
    header: "VM",
    cell: ({ row: { original: v } }) => (
      <span className="block">
        <span className="font-medium">{v.name}</span>
        {size(v) && <span className="text-muted-foreground block text-[13px]">{size(v)}</span>}
      </span>
    ),
  },
  { accessorKey: "status", header: "Status", cell: ({ row }) => <Status options={VM_STATUSES} value={row.original.status} /> },
  { id: "client", accessorFn: (v) => v.client?.name, sortUndefined: "last", header: "Client", cell: ({ row }) => row.original.client?.name ?? "—" },
  { id: "project", accessorFn: (v) => v.project?.name, sortUndefined: "last", header: "Project", cell: ({ row }) => <Muted>{row.original.project?.name}</Muted> },
  { id: "provider", accessorFn: (v) => v.provider ?? undefined, sortUndefined: "last", header: "Provider", cell: ({ row }) => <Muted>{row.original.provider}</Muted> },
  { id: "ipAddress", accessorFn: (v) => v.ipAddress ?? undefined, sortUndefined: "last", header: "IP address", cell: ({ row }) => <Muted>{row.original.ipAddress}</Muted> },
  {
    id: "renewsOn",
    accessorFn: (v) => v.renewsOn ?? undefined,
    sortUndefined: "last",
    header: "Renews",
    cell: ({ row: { original: v } }) => <RenewalDate date={v.renewsOn} ignore={v.status === "retired"} />,
  },
  {
    id: "monthlyCostRupees",
    accessorFn: (v) => v.monthlyCostRupees ?? undefined,
    sortUndefined: "last",
    header: "Cost a month",
    meta: { numeric: true },
    cell: ({ row: { original: v } }) => (v.monthlyCostRupees === null ? "—" : formatRupees(v.monthlyCostRupees)),
  },
];

const EXCEL_COLUMNS: ExcelColumn<Vm>[] = [
  { header: "VM", value: (v) => v.name, width: 24 },
  { header: "Status", value: (v) => statusOf(VM_STATUSES, v.status).label },
  { header: "Client", value: (v) => v.client?.name, width: 28 },
  { header: "Project", value: (v) => v.project?.name, width: 28 },
  { header: "Provider", value: (v) => v.provider },
  { header: "IP address", value: (v) => v.ipAddress },
  { header: "Operating system", value: (v) => v.operatingSystem },
  { header: "CPU cores", value: (v) => v.cpuCores },
  { header: "Memory (GB)", value: (v) => v.ramGb },
  { header: "Disk (GB)", value: (v) => v.diskGb },
  { header: "Renews on", value: (v) => v.renewsOn, type: "date" },
  { header: "Cost a month (₹)", value: (v) => v.monthlyCostRupees, type: "rupees" },
  { header: "Notes", value: (v) => v.notes, width: 40 },
];

export default function VmsPage() {
  const clients = useClientOptions();
  const projects = useProjectOptions();
  return (
    <ResourcePage
      resource="vms"
      title="VMs"
      noun="VM"
      description="Virtual machines you rent or run, and what they cost."
      emptyHint="Add your first one, and link it to a project or client."
      query={useVms()}
      columns={COLUMNS}
      excelColumns={EXCEL_COLUMNS}
      searchText={(v) => [v.name, v.client?.name, v.project?.name, v.provider, v.ipAddress, v.operatingSystem]}
      filters={[
        { param: "status", label: "Status", allLabel: "All statuses", options: VM_STATUSES, matches: (v, value) => v.status === value },
        { param: "client", label: "Client", allLabel: "All clients", options: clients, matches: (v, value) => v.client?.id === value },
        { param: "project", label: "Project", allLabel: "All projects", options: projects, matches: (v, value) => v.project?.id === value },
      ]}
      renderForm={(vm, onClose) => <VmForm vm={vm} onClose={onClose} />}
    />
  );
}
