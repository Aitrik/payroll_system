import type { ColumnDef } from "@tanstack/react-table";
import { ROUTES } from "@/config/routes";
import type { ExcelColumn } from "@/shared/utils/excel";
import { CountLink, Muted, Status } from "../components/cells";
import { ClientForm } from "../components/client-form";
import { ResourcePage } from "../components/resource-page";
import { CLIENT_STATUSES, statusOf } from "../constants/business-options";
import { useClients } from "../hooks/use-business";
import type { Client } from "../schemas/business.schemas";

const COLUMNS: ColumnDef<Client>[] = [
  { accessorKey: "name", header: "Client", cell: ({ row }) => <span className="font-medium">{row.original.name}</span> },
  { accessorKey: "status", header: "Status", cell: ({ row }) => <Status options={CLIENT_STATUSES} value={row.original.status} /> },
  {
    id: "contact",
    accessorFn: (c) => c.contactName ?? c.email ?? undefined,
    sortUndefined: "last",
    header: "Contact",
    cell: ({ row: { original: c } }) => (
      <span className="block">
        {c.contactName || c.email || "—"}
        {c.contactName && c.email && <span className="text-muted-foreground block text-[13px]">{c.email}</span>}
      </span>
    ),
  },
  { id: "phone", accessorFn: (c) => c.phone ?? undefined, sortUndefined: "last", header: "Phone", cell: ({ row }) => <Muted>{row.original.phone}</Muted> },
  {
    accessorKey: "projectCount",
    header: "Projects",
    cell: ({ row: { original: c } }) => <CountLink count={c.projectCount} to={`${ROUTES.projects}?client=${c.id}`} label={`projects for ${c.name}`} />,
  },
  {
    accessorKey: "domainCount",
    header: "Domains",
    cell: ({ row: { original: c } }) => <CountLink count={c.domainCount} to={`${ROUTES.domains}?client=${c.id}`} label={`domains for ${c.name}`} />,
  },
  {
    accessorKey: "vmCount",
    header: "VMs",
    cell: ({ row: { original: c } }) => <CountLink count={c.vmCount} to={`${ROUTES.vms}?client=${c.id}`} label={`VMs for ${c.name}`} />,
  },
];

const EXCEL_COLUMNS: ExcelColumn<Client>[] = [
  { header: "Client", value: (c) => c.name, width: 28 },
  { header: "Status", value: (c) => statusOf(CLIENT_STATUSES, c.status).label },
  { header: "Contact", value: (c) => c.contactName, width: 24 },
  { header: "Email", value: (c) => c.email, width: 28 },
  { header: "Phone", value: (c) => c.phone },
  { header: "GSTIN", value: (c) => c.gstin, width: 20 },
  { header: "Projects", value: (c) => c.projectCount },
  { header: "Domains", value: (c) => c.domainCount },
  { header: "VMs", value: (c) => c.vmCount },
  { header: "Notes", value: (c) => c.notes, width: 40 },
];

const FILTERS = [
  { param: "status", label: "Status", allLabel: "All statuses", options: CLIENT_STATUSES, matches: (c: Client, v: string) => c.status === v },
];
const inUse = (c: Client) => (c.projectCount + c.domainCount + c.vmCount > 0 ? "in use" : null);

export default function ClientsPage() {
  return (
    <ResourcePage
      resource="clients"
      title="Clients"
      noun="client"
      description="Who you work for, and what you look after for them."
      emptyHint="Add your first one, then link projects, domains and VMs to it."
      query={useClients()}
      columns={COLUMNS}
      excelColumns={EXCEL_COLUMNS}
      searchText={(c) => [c.name, c.contactName, c.email, c.phone, c.gstin]}
      filters={FILTERS}
      inUse={inUse}
      renderForm={(client, onClose) => <ClientForm client={client} onClose={onClose} />}
    />
  );
}
