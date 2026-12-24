import type { ColumnDef } from "@tanstack/react-table";
import { MoreHorizontal, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { ROLE_LABELS } from "@/config/permissions";
import { useCurrentUser } from "@/features/auth";
import { LoginDialog, type LoginAction, type LoginTarget } from "@/features/logins";
import { DataTable, type ServerTableState } from "@/shared/components/data-table";
import { FilterSelect } from "@/shared/components/filter-select";
import { Page } from "@/shared/components/page";
import { Person } from "@/shared/components/person";
import { SearchInput } from "@/shared/components/search-input";
import { EmptyState } from "@/shared/components/states";
import { StatusBadge, type Tone } from "@/shared/components/status-badge";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/shared/components/ui/dropdown-menu";
import { useDebounce } from "@/shared/hooks/use-debounce";
import type { ExcelColumn } from "@/shared/utils/excel";
import { formatDate } from "@/shared/utils/format";
import { AddUserDialog } from "../components/add-user-dialog";
import { useUsers } from "../hooks/use-users";
import type { PortalUser } from "../schemas/user.schemas";
import { usersService } from "../service/users.service";

const STATUSES: Record<PortalUser["status"], { label: string; tone: Tone }> = {
  active: { label: "Active", tone: "success" },
  inactive: { label: "Inactive", tone: "secondary" },
  locked: { label: "Locked", tone: "danger" },
};

const columnsFor = (ownEmail: string, choose: (user: PortalUser, action: LoginAction) => void): ColumnDef<PortalUser, string>[] => [
  { accessorKey: "name", header: "User", cell: ({ row }) => <Person name={row.original.name} detail={row.original.email} /> },
  { accessorKey: "role", header: "Role", cell: ({ row }) => <Badge variant="outline">{ROLE_LABELS[row.original.role]}</Badge> },
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) => {
      const status = STATUSES[row.original.status];
      return <StatusBadge tone={status.tone}>{status.label}</StatusBadge>;
    },
  },
  { accessorKey: "created_at", header: "Added", cell: (c) => formatDate(c.getValue()) },
  {
    id: "actions",
    header: () => <span className="sr-only">Actions</span>,
    enableSorting: false,
    meta: { className: "w-12" },
    cell: ({ row: { original: user } }) =>
      // Your own password is under Settings.
      user.email !== ownEmail && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${user.name}`}>
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {user.status !== "inactive" && (
              <DropdownMenuItem onSelect={() => choose(user, "reset")}>Reset password</DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={() => choose(user, user.status === "inactive" ? "on" : "off")}>
              {user.status === "inactive" ? "Turn on login" : "Turn off login"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
  },
];

const EXCEL_COLUMNS: ExcelColumn<PortalUser>[] = [
  { header: "Name", value: (u) => u.name, width: 26 },
  { header: "Email", value: (u) => u.email, width: 34 },
  { header: "Role", value: (u) => ROLE_LABELS[u.role] },
  { header: "Status", value: (u) => STATUSES[u.status].label },
  { header: "Added", value: (u) => u.created_at, type: "date" },
];

export default function UsersPage() {
  const [table, setTable] = useState<ServerTableState>({ page: 1, pageSize: 10, sort: { field: "name", order: "asc" } });
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [adding, setAdding] = useState(false);
  const [login, setLogin] = useState<{ target: LoginTarget; action: LoginAction } | null>(null);
  const { email } = useCurrentUser();
  const columns = useMemo(
    () => columnsFor(email, ({ id, name }, action) => setLogin({ target: { type: "user", id, name }, action })),
    [email],
  );
  const name = useDebounce(search.trim());
  const query = {
    sortField: table.sort?.field,
    sortOrder: table.sort?.order,
    name: name || undefined,
    role: role || undefined,
  };
  const { data, error, refetch } = useUsers({ ...query, page: table.page, pageSize: table.pageSize });
  const backToFirstPage = () => setTable((t) => ({ ...t, page: 1 }));

  return (
    <Page
      title="Portal users"
      description="People who can sign in, and what they're allowed to do."
      actions={
        <Button size="sm" onClick={() => setAdding(true)}>
          <Plus />
          Add user
        </Button>
      }
    >
      <DataTable
        label="Portal users"
        columns={columns}
        data={data?.data}
        error={error}
        onRetry={refetch}
        getRowId={(row) => row.id}
        server={{ total: data?.total ?? 0, state: table, onChange: setTable }}
        excel={{ fileName: "Portal users", columns: EXCEL_COLUMNS, loadRows: () => usersService.listMatching(query) }}
        toolbar={
          <>
            <SearchInput
              value={search}
              onChange={(value) => {
                setSearch(value);
                backToFirstPage();
              }}
              placeholder="Search first or last name"
            />
            <FilterSelect
              label="Role"
              allLabel="All roles"
              value={role}
              onChange={(value) => {
                setRole(value);
                backToFirstPage();
              }}
              options={Object.entries(ROLE_LABELS).map(([value, label]) => ({ value, label }))}
            />
          </>
        }
        empty={<EmptyState title="No matches" description="Try another name or role." />}
      />
      {adding && <AddUserDialog onClose={() => setAdding(false)} />}
      {login && <LoginDialog {...login} onClose={() => setLogin(null)} />}
    </Page>
  );
}
