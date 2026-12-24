import type { ColumnDef } from "@tanstack/react-table";
import type { ExcelColumn } from "@/shared/utils/excel";
import { formatRupees } from "@/shared/utils/format";
import { Muted, RenewalDate } from "../components/cells";
import { DomainForm } from "../components/domain-form";
import { useClientOptions, useProjectOptions } from "../components/link-fields";
import { ResourcePage } from "../components/resource-page";
import { useDomains } from "../hooks/use-business";
import type { Domain } from "../schemas/business.schemas";

const COLUMNS: ColumnDef<Domain>[] = [
  { accessorKey: "name", header: "Domain", cell: ({ row }) => <span className="font-medium">{row.original.name}</span> },
  { id: "client", accessorFn: (d) => d.client?.name, sortUndefined: "last", header: "Client", cell: ({ row }) => row.original.client?.name ?? "—" },
  { id: "project", accessorFn: (d) => d.project?.name, sortUndefined: "last", header: "Project", cell: ({ row }) => <Muted>{row.original.project?.name}</Muted> },
  { id: "registrar", accessorFn: (d) => d.registrar ?? undefined, sortUndefined: "last", header: "Registrar", cell: ({ row }) => <Muted>{row.original.registrar}</Muted> },
  {
    id: "expiresOn",
    accessorFn: (d) => d.expiresOn ?? undefined,
    sortUndefined: "last",
    header: "Expires",
    cell: ({ row: { original: d } }) => <RenewalDate date={d.expiresOn} autoRenew={d.autoRenew} />,
  },
  { accessorKey: "autoRenew", header: "Auto-renew", cell: ({ row }) => (row.original.autoRenew ? "Yes" : "No") },
  {
    id: "yearlyCostRupees",
    accessorFn: (d) => d.yearlyCostRupees ?? undefined,
    sortUndefined: "last",
    header: "Cost a year",
    meta: { numeric: true },
    cell: ({ row: { original: d } }) => (d.yearlyCostRupees === null ? "—" : formatRupees(d.yearlyCostRupees)),
  },
];

const EXCEL_COLUMNS: ExcelColumn<Domain>[] = [
  { header: "Domain", value: (d) => d.name, width: 28 },
  { header: "Client", value: (d) => d.client?.name, width: 28 },
  { header: "Project", value: (d) => d.project?.name, width: 28 },
  { header: "Registrar", value: (d) => d.registrar },
  { header: "Expires on", value: (d) => d.expiresOn, type: "date" },
  { header: "Auto-renew", value: (d) => (d.autoRenew ? "Yes" : "No") },
  { header: "Cost a year (₹)", value: (d) => d.yearlyCostRupees, type: "rupees" },
  { header: "Notes", value: (d) => d.notes, width: 40 },
];

export default function DomainsPage() {
  const clients = useClientOptions();
  const projects = useProjectOptions();
  return (
    <ResourcePage
      resource="domains"
      title="Domains"
      noun="domain"
      description="Domain names you look after, and when they expire."
      emptyHint="Add your first one to be reminded before it expires."
      query={useDomains()}
      columns={COLUMNS}
      excelColumns={EXCEL_COLUMNS}
      searchText={(d) => [d.name, d.client?.name, d.project?.name, d.registrar]}
      filters={[
        { param: "client", label: "Client", allLabel: "All clients", options: clients, matches: (d, v) => d.client?.id === v },
        { param: "project", label: "Project", allLabel: "All projects", options: projects, matches: (d, v) => d.project?.id === v },
      ]}
      renderForm={(domain, onClose) => <DomainForm domain={domain} onClose={onClose} />}
    />
  );
}
