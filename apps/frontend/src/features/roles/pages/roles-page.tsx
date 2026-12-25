import type { ColumnDef } from "@tanstack/react-table";
import { Plus } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { ROUTES } from "@/config/routes";
import { Page } from "@/shared/components/page";
import { RecordList } from "@/shared/components/record-list";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import type { ExcelColumn } from "@/shared/utils/excel";
import { RoleForm } from "../components/role-form";
import { describeRole } from "../constants/permission-groups";
import { useDeleteRole, useRoles } from "../hooks/use-roles";
import type { Role } from "../schemas/role.schemas";

// The columns hold text and numbers.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const COLUMNS: ColumnDef<Role, any>[] = [
  {
    accessorKey: "name",
    header: "Role",
    cell: ({ row }) => (
      <span className="flex items-center gap-2 font-medium">
        {row.original.name}
        {row.original.kind !== "custom" && <Badge variant="outline">Built in</Badge>}
      </span>
    ),
  },
  { id: "can", accessorFn: describeRole, header: "Can do", meta: { className: "min-w-64 whitespace-normal" } },
  {
    accessorKey: "userCount",
    header: "People",
    cell: ({ row }) =>
      row.original.userCount > 0 ? (
        <Link
          to={`${ROUTES.users}?role=${row.original.id}`}
          aria-label={`${row.original.userCount} people with the role ${row.original.name}`}
          className="focus-visible:ring-ring rounded underline underline-offset-3 outline-none focus-visible:ring-2"
        >
          {row.original.userCount}
        </Link>
      ) : (
        "0"
      ),
  },
];
const EXCEL_COLUMNS: ExcelColumn<Role>[] = [
  { header: "Role", value: (r) => r.name, width: 24 },
  { header: "Can do", value: describeRole, width: 80 },
  { header: "People", value: (r) => r.userCount },
];
const isFixed = (role: Role) => role.kind !== "custom";
const inUse = (role: Role) => (role.userCount > 0 ? "people have it" : null);

export default function RolesPage() {
  const query = useRoles();
  const remove = useDeleteRole();
  const [adding, setAdding] = useState(false);
  return (
    <Page
      title="Roles"
      description="What each kind of person can see and do. Give people a role under Portal users."
      actions={
        <Button size="sm" onClick={() => setAdding(true)}>
          <Plus />
          Add role
        </Button>
      }
    >
      <RecordList
        title="Roles"
        noun="role"
        emptyHint="Add one, then give it to people."
        query={query}
        columns={COLUMNS}
        excelColumns={EXCEL_COLUMNS}
        searchText={(r) => [r.name, describeRole(r)]}
        canManage
        isFixed={isFixed}
        inUse={inUse}
        remove={remove}
        deleteNote="Nobody has this role. It can't be undone, but you can add it again."
        renderForm={(role, onClose) => <RoleForm role={role} onClose={onClose} />}
        adding={adding}
        onAddingEnd={() => setAdding(false)}
      />
    </Page>
  );
}
