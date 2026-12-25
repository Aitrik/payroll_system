import type { ColumnDef } from "@tanstack/react-table";
import { MoreHorizontal, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { ROUTES } from "@/config/routes";
import { useCan } from "@/features/auth";
import { DepartmentFilter } from "@/features/departments";
import { AssignSalaryDialog, describeSalary, useCurrentSalaries } from "@/features/salary-structure";
import { ApiError } from "@/shared/api";
import { DataTable, type ServerTableState } from "@/shared/components/data-table";
import { FilterSelect } from "@/shared/components/filter-select";
import { FormError } from "@/shared/components/form-error";
import { Page } from "@/shared/components/page";
import { Person } from "@/shared/components/person";
import { SearchInput } from "@/shared/components/search-input";
import { EmptyState } from "@/shared/components/states";
import { Button } from "@/shared/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/shared/components/ui/dropdown-menu";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { useDebounce } from "@/shared/hooks/use-debounce";
import type { ExcelColumn } from "@/shared/utils/excel";
import { formatDate } from "@/shared/utils/format";
import { AddEmployeeSheet } from "../components/add-employee-sheet";
import { EditEmployeeById } from "../components/edit-employee-by-id";
import { EmployeeStatusBadge, PfBadge } from "../components/employee-badges";
import { EMPLOYEE_STATUSES, EMPLOYMENT_TYPES, labelOf } from "../constants/employee-options";
import { useEmployees } from "../hooks/use-employees";
import type { Employee } from "../schemas/employee.schemas";
import { employeesService } from "../service/employees.service";

export default function EmployeesPage() {
  const navigate = useNavigate();
  const can = useCan();
  const [canManage, seesSalaries, setsSalaries] = [can("employees.manage"), can("salaries.view"), can("salaries.manage")];
  const [table, setTable] = useState<ServerTableState>({ page: 1, pageSize: 10, sort: { field: "employeeCode", order: "asc" } });
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  // The Departments page links here with one chosen.
  const [params] = useSearchParams();
  const [department, setDepartment] = useState(params.get("department") ?? "");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [settingSalary, setSettingSalary] = useState<Employee | null>(null);

  const appliedSearch = useDebounce(search.trim());
  const query = {
    sortField: table.sort?.field,
    sortOrder: table.sort?.order,
    search: appliedSearch || undefined,
    status: status || undefined,
    department: department || undefined,
  };
  const { data, error, refetch } = useEmployees({ ...query, page: table.page, pageSize: table.pageSize });
  const { data: salaries, error: salariesError } = useCurrentSalaries();
  const filtered = !!(appliedSearch || status || department);

  const columns = useMemo<ColumnDef<Employee, string>[]>(() => {
    const salaryColumns: ColumnDef<Employee, string>[] = [
      {
        id: "pf",
        accessorFn: () => "", // The backend sorts this and the salary.
        header: "PF",
        cell: ({ row }) => {
          if (salariesError) return "—";
          return salaries ? <PfBadge salary={salaries.get(row.original.id)} /> : <Skeleton className="h-5 w-14" />;
        },
      },
      {
        id: "salary",
        accessorFn: () => "",
        header: "Salary",
        meta: { numeric: true },
        cell: ({ row }) => {
          const salary = salaries?.get(row.original.id);
          return salary ? describeSalary(salary.assignment) : "—";
        },
      },
    ];
    return [
      {
        id: "name",
        accessorKey: "name",
        header: "Employee",
        cell: ({ row }) => (
          <Link to={ROUTES.employee(row.original.id)} className="focus-visible:ring-ring rounded outline-none focus-visible:ring-2">
            <Person name={row.original.name} detail={row.original.designation} />
          </Link>
        ),
      },
      { accessorKey: "employeeCode", header: "Code" },
      { accessorKey: "department", header: "Department", cell: (c) => c.getValue() || "—" },
      { accessorKey: "dateOfJoining", header: "Joined", cell: (c) => formatDate(c.getValue()) },
      { accessorKey: "status", header: "Status", cell: ({ row }) => <EmployeeStatusBadge status={row.original.status} /> },
      ...(seesSalaries ? salaryColumns : []),
      {
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        enableSorting: false,
        meta: { className: "w-12" },
        cell: ({ row }) => (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${row.original.name}`}>
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild>
                <Link to={ROUTES.employee(row.original.id)}>View profile</Link>
              </DropdownMenuItem>
              {canManage && <DropdownMenuItem onSelect={() => setEditing(row.original)}>Edit details</DropdownMenuItem>}
              {setsSalaries && <DropdownMenuItem onSelect={() => setSettingSalary(row.original)}>Set salary</DropdownMenuItem>}
            </DropdownMenuContent>
          </DropdownMenu>
        ),
      },
    ];
  }, [salaries, salariesError, canManage, seesSalaries, setsSalaries]);

  const excelColumns = useMemo<ExcelColumn<Employee>[]>(() => {
    const salaryOf = (e: Employee) => salaries?.get(e.id);
    return [
      { header: "Employee code", value: (e) => e.employeeCode },
      { header: "Name", value: (e) => e.name, width: 26 },
      { header: "Department", value: (e) => e.department },
      { header: "Designation", value: (e) => e.designation, width: 22 },
      { header: "Work location", value: (e) => e.workLocation, width: 22 },
      { header: "Employment type", value: (e) => labelOf(EMPLOYMENT_TYPES, e.employmentType) },
      { header: "Joined", value: (e) => e.dateOfJoining, type: "date" },
      { header: "Status", value: (e) => labelOf(EMPLOYEE_STATUSES, e.status) },
      ...(!seesSalaries ? [] : ([
      { header: "PF", value: (e) => (salaryOf(e) ? (salaryOf(e)?.hasPf ? "PF" : "No PF") : "No salary set") },
      { header: "Paid by", value: (e) => salaryOf(e)?.assignment.structureName, width: 22 },
      { header: "Yearly CTC (₹)", value: (e) => salaryOf(e)?.assignment.annualCtcRupees || null, type: "rupees", width: 18 },
      { header: "Monthly Basic, if Basic only (₹)", value: (e) => salaryOf(e)?.assignment.monthlyBasicRupees, type: "rupees" },
      ] satisfies ExcelColumn<Employee>[])),
    ];
  }, [salaries, seesSalaries]);

  const backToFirstPage = () => setTable((t) => ({ ...t, page: 1 }));

  return (
    <Page
      title="Employees"
      description="Everyone on your payroll, with and without PF."
      actions={
        canManage && (
          <Button size="sm" onClick={() => setAdding(true)}>
            <Plus />
            Add employee
          </Button>
        )
      }
    >
      {salariesError && <FormError error="Salary details couldn't be loaded, so PF isn't shown. Reload the page to try again." />}
      <DataTable
        label="Employees"
        columns={columns}
        data={data?.data}
        error={error}
        onRetry={refetch}
        getRowId={(row) => row.id}
        onRowClick={(row) => navigate(ROUTES.employee(row.id))}
        server={{ total: data?.total ?? 0, state: table, onChange: setTable }}
        excel={{
          fileName: "Employees",
          columns: excelColumns,
          loadRows: async () => {
            // Without this, everyone would be exported as having no salary.
            if (seesSalaries && !salaries) throw new ApiError(0, "NOT_LOADED", "Salaries haven't loaded yet. Try again in a moment.");
            return employeesService.listMatching(query);
          },
        }}
        toolbar={
          <>
            <SearchInput
              value={search}
              onChange={(value) => {
                setSearch(value);
                backToFirstPage();
              }}
              placeholder="Search name or code"
            />
            <FilterSelect
              label="Status"
              allLabel="All statuses"
              value={status}
              onChange={(value) => {
                setStatus(value);
                backToFirstPage();
              }}
              options={EMPLOYEE_STATUSES}
            />
            <DepartmentFilter
              value={department}
              onChange={(value) => {
                setDepartment(value);
                backToFirstPage();
              }}
            />
          </>
        }
        empty={
          filtered ? (
            <EmptyState title="No matches" description="Try another search, status or department." />
          ) : (
            <EmptyState title="No employees yet" description="Add your first employee to start running payroll." />
          )
        }
      />
      {adding && <AddEmployeeSheet onClose={() => setAdding(false)} />}
      {editing && <EditEmployeeById id={editing.id} onClose={() => setEditing(null)} />}
      {settingSalary && <AssignSalaryDialog employee={settingSalary} onClose={() => setSettingSalary(null)} />}
    </Page>
  );
}
