import type { ColumnDef } from "@tanstack/react-table";
import { MoreHorizontal, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { ROUTES } from "@/config/routes";
import { useCurrentUser } from "@/features/auth";
import { AddEmployeeSheet } from "@/features/employees";
import { LoginDialog, type LoginAction, type LoginTarget } from "@/features/logins";
import { ChangeRoleDialog, useRoles } from "@/features/roles";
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

type Action = LoginAction | "role" | "employee";

const columnsFor = (ownEmail: string, choose: (user: PortalUser, action: Action) => void): ColumnDef<PortalUser, string>[] => [
  { accessorKey: "name", header: "User", cell: ({ row }) => <Person name={row.original.name} detail={row.original.email} /> },
  { accessorKey: "role", header: "Role", cell: ({ row }) => <Badge variant="outline">{row.original.role.name}</Badge> },
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) => {
      const status = STATUSES[row.original.status];
      return <StatusBadge tone={status.tone}>{status.label}</StatusBadge>;
    },
  },
  { id: "employee", accessorFn: (u) => (u.employeeId ? "Yes" : "No"), header: "Employee", enableSorting: false },
  { accessorKey: "created_at", header: "Added", cell: (c) => formatDate(c.getValue()) },
  {
    id: "actions",
    header: () => <span className="sr-only">Actions</span>,
    enableSorting: false,
    meta: { className: "w-12" },
    cell: ({ row: { original: user } }) => {
      // Your own password is under Settings, and someone else has to change your role.
      const isOwn = user.email === ownEmail;
      return (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${user.name}`}>
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {user.employeeId ? (
              <DropdownMenuItem asChild>
                <Link to={ROUTES.employee(user.employeeId)}>View employee</Link>
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onSelect={() => choose(user, "employee")}>Add as employee</DropdownMenuItem>
            )}
            {!isOwn && (
              <>
                <DropdownMenuItem onSelect={() => choose(user, "role")}>Change role</DropdownMenuItem>
                {user.status !== "inactive" && (
                  <DropdownMenuItem onSelect={() => choose(user, "reset")}>Reset password</DropdownMenuItem>
                )}
                <DropdownMenuItem onSelect={() => choose(user, user.status === "inactive" ? "on" : "off")}>
                  {user.status === "inactive" ? "Turn on login" : "Turn off login"}
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      );
    },
  },
];

const EXCEL_COLUMNS: ExcelColumn<PortalUser>[] = [
  { header: "Name", value: (u) => u.name, width: 26 },
  { header: "Email", value: (u) => u.email, width: 34 },
  { header: "Role", value: (u) => u.role.name },
  { header: "Employee", value: (u) => (u.employeeId ? "Yes" : "No") },
  { header: "Status", value: (u) => STATUSES[u.status].label },
  { header: "Added", value: (u) => u.created_at, type: "date" },
];

export default function UsersPage() {
  const [table, setTable] = useState<ServerTableState>({ page: 1, pageSize: 10, sort: { field: "name", order: "asc" } });
  const [search, setSearch] = useState("");
  // The Roles page links here with one chosen.
  const [params] = useSearchParams();
  const [role, setRole] = useState(params.get("role") ?? "");
  const { data: roles = [] } = useRoles();
  const [adding, setAdding] = useState(false);
  const [login, setLogin] = useState<{ target: LoginTarget; action: LoginAction } | null>(null);
  const [chosen, setChosen] = useState<{ user: PortalUser; action: "role" | "employee" } | null>(null);
  const { email } = useCurrentUser();
  const columns = useMemo(
    () =>
      columnsFor(email, (user, action) => {
        if (action === "role" || action === "employee") setChosen({ user, action });
        else setLogin({ target: { type: "user", id: user.id, name: user.name }, action });
      }),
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
              options={roles.map((r) => ({ value: r.id, label: r.name }))}
            />
          </>
        }
        empty={<EmptyState title="No matches" description="Try another name or role." />}
      />
      {adding && <AddUserDialog onClose={() => setAdding(false)} />}
      {chosen?.action === "employee" && <AddEmployeeSheet login={chosen.user} onClose={() => setChosen(null)} />}
      {chosen?.action === "role" && (
        <ChangeRoleDialog
          user={{ id: chosen.user.id, name: chosen.user.name, roleId: chosen.user.role.id, isEmployee: !!chosen.user.employeeId }}
          onClose={() => setChosen(null)}
        />
      )}
      {login && <LoginDialog {...login} onClose={() => setLogin(null)} />}
    </Page>
  );
}
