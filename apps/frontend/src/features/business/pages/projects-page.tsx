import type { ColumnDef } from "@tanstack/react-table";
import { ROUTES } from "@/config/routes";
import type { ExcelColumn } from "@/shared/utils/excel";
import { formatDate } from "@/shared/utils/format";
import { CountLink, Muted, Status } from "../components/cells";
import { useClientOptions } from "../components/link-fields";
import { ProjectForm } from "../components/project-form";
import { ResourcePage } from "../components/resource-page";
import { PROJECT_STATUSES, statusOf } from "../constants/business-options";
import { useProjects } from "../hooks/use-business";
import type { Project } from "../schemas/business.schemas";
import { projectDue, RENEWAL_NOTICE_DAYS } from "../service/renewals";

const COLUMNS: ColumnDef<Project>[] = [
  { accessorKey: "name", header: "Project", cell: ({ row }) => <span className="font-medium">{row.original.name}</span> },
  { id: "client", accessorFn: (p) => p.client?.name, sortUndefined: "last", header: "Client", cell: ({ row }) => row.original.client?.name ?? "—" },
  { accessorKey: "status", header: "Status", cell: ({ row }) => <Status options={PROJECT_STATUSES} value={row.original.status} /> },
  { id: "lead", accessorFn: (p) => p.lead?.name, sortUndefined: "last", header: "Lead", cell: ({ row }) => <Muted>{row.original.lead?.name}</Muted> },
  { id: "dueDate", accessorFn: (p) => p.dueDate ?? undefined, sortUndefined: "last", header: "Due", cell: ({ row }) => formatDate(row.original.dueDate) },
  {
    accessorKey: "domainCount",
    header: "Domains",
    cell: ({ row: { original: p } }) => <CountLink count={p.domainCount} to={`${ROUTES.domains}?project=${p.id}`} label={`domains in ${p.name}`} />,
  },
  {
    accessorKey: "vmCount",
    header: "VMs",
    cell: ({ row: { original: p } }) => <CountLink count={p.vmCount} to={`${ROUTES.vms}?project=${p.id}`} label={`VMs in ${p.name}`} />,
  },
];

const EXCEL_COLUMNS: ExcelColumn<Project>[] = [
  { header: "Project", value: (p) => p.name, width: 28 },
  { header: "Client", value: (p) => p.client?.name, width: 28 },
  { header: "Status", value: (p) => statusOf(PROJECT_STATUSES, p.status).label },
  { header: "Lead", value: (p) => p.lead?.name, width: 24 },
  { header: "Starts on", value: (p) => p.startDate, type: "date" },
  { header: "Due on", value: (p) => p.dueDate, type: "date" },
  { header: "Domains", value: (p) => p.domainCount },
  { header: "VMs", value: (p) => p.vmCount },
  { header: "Notes", value: (p) => p.notes, width: 40 },
];

const DUE_OPTIONS = [
  { value: "overdue", label: "Overdue" },
  { value: "soon", label: `Due within ${RENEWAL_NOTICE_DAYS} days` },
];
const inUse = (p: Project) => (p.domainCount + p.vmCount > 0 ? "in use" : null);

export default function ProjectsPage() {
  const clients = useClientOptions();
  return (
    <ResourcePage
      resource="projects"
      title="Projects"
      noun="project"
      description="The work you do for clients, or for yourselves."
      emptyHint="Add your first one, with or without a client."
      query={useProjects()}
      columns={COLUMNS}
      excelColumns={EXCEL_COLUMNS}
      searchText={(p) => [p.name, p.client?.name, p.lead?.name]}
      filters={[
        { param: "status", label: "Status", allLabel: "All statuses", options: PROJECT_STATUSES, matches: (p, v) => p.status === v },
        { param: "client", label: "Client", allLabel: "All clients", options: clients, matches: (p, v) => p.client?.id === v },
        { param: "due", label: "Due date", allLabel: "Any due date", options: DUE_OPTIONS, matches: (p, v) => projectDue(p) === v },
      ]}
      inUse={inUse}
      renderForm={(project, onClose) => <ProjectForm project={project} onClose={onClose} />}
    />
  );
}
