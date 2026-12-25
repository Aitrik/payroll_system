import type { ColumnDef } from "@tanstack/react-table";
import { useStateOptions } from "@/features/deductions";
import { RecordList } from "@/shared/components/record-list";
import { StatusBadge } from "@/shared/components/status-badge";
import type { ExcelColumn } from "@/shared/utils/excel";
import { formatDate, weekdayName } from "@/shared/utils/format";
import { useDeleteMaster, useMaster } from "../hooks/use-masters";
import type { Designation, Holiday, LeaveType, WorkLocation } from "../schemas/masters.schemas";
import { DesignationForm, HolidayForm, LeaveTypeForm, WorkLocationForm } from "./master-forms";

/** The page opens the empty form with these. Only people who may change masters see the page. */
export interface MasterListProps {
  adding: boolean;
  onAddingEnd: () => void;
}

const bold = (c: { getValue: () => unknown }) => <span className="font-medium">{c.getValue() as string}</span>;
const inUse = ({ employeeCount }: { employeeCount: number }) => (employeeCount > 0 ? "has employees" : null);

const DESIGNATION_COLUMNS: ColumnDef<Designation>[] = [
  { accessorKey: "name", header: "Designation", cell: bold },
  { accessorKey: "employeeCount", header: "Employees" },
];
const DESIGNATION_EXCEL: ExcelColumn<Designation>[] = [
  { header: "Designation", value: (d) => d.name, width: 28 },
  { header: "Employees", value: (d) => d.employeeCount },
];

export function DesignationList(props: MasterListProps) {
  return (
    <RecordList
      {...props}
      title="Designations"
      noun="designation"
      emptyHint="Add the job titles you use, then choose them for employees."
      query={useMaster("designations")}
      columns={DESIGNATION_COLUMNS}
      excelColumns={DESIGNATION_EXCEL}
      searchText={(d) => [d.name]}
      canManage
      inUse={inUse}
      remove={useDeleteMaster("designations")}
      deleteNote="No employees have it. Payslips already generated keep the name."
      renderForm={(record, onClose) => <DesignationForm record={record} onClose={onClose} />}
    />
  );
}

export function WorkLocationList(props: MasterListProps) {
  const { nameOf } = useStateOptions();
  const columns: ColumnDef<WorkLocation>[] = [
    { accessorKey: "name", header: "Work location", cell: bold },
    { id: "state", accessorFn: (l) => nameOf(l.state), header: "Professional tax" },
    { accessorKey: "employeeCount", header: "Employees" },
  ];
  return (
    <RecordList
      {...props}
      title="Work locations"
      noun="work location"
      emptyHint="Add one for people who work in another state, so their professional tax is right."
      query={useMaster("workLocations")}
      columns={columns}
      excelColumns={[
        { header: "Work location", value: (l) => l.name, width: 28 },
        { header: "Professional tax", value: (l) => nameOf(l.state), width: 28 },
        { header: "Employees", value: (l) => l.employeeCount },
      ]}
      searchText={(l) => [l.name, nameOf(l.state)]}
      canManage
      inUse={inUse}
      remove={useDeleteMaster("workLocations")}
      deleteNote="No employees work there."
      renderForm={(record, onClose) => <WorkLocationForm record={record} onClose={onClose} />}
    />
  );
}

const HOLIDAY_COLUMNS: ColumnDef<Holiday>[] = [
  { accessorKey: "date", header: "Date", cell: ({ row }) => formatDate(row.original.date) },
  { id: "weekday", accessorFn: (h) => weekdayName(h.date), header: "Day", enableSorting: false },
  { accessorKey: "name", header: "Holiday", cell: bold },
];
const HOLIDAY_EXCEL: ExcelColumn<Holiday>[] = [
  { header: "Date", value: (h) => h.date, type: "date" },
  { header: "Day", value: (h) => weekdayName(h.date) },
  { header: "Holiday", value: (h) => h.name, width: 28 },
];

export function HolidayList(props: MasterListProps) {
  return (
    <RecordList
      {...props}
      title="Holidays"
      noun="holiday"
      emptyHint='Tick them off with "Add from list", so nobody counts as absent on them.'
      query={useMaster("holidays")}
      columns={HOLIDAY_COLUMNS}
      excelColumns={HOLIDAY_EXCEL}
      searchText={(h) => [h.name, formatDate(h.date)]}
      canManage
      remove={useDeleteMaster("holidays")}
      deleteNote="People who didn't come in on that day then count as absent, unless it's a day off."
      renderForm={(record, onClose) => <HolidayForm record={record} onClose={onClose} />}
    />
  );
}

const LEAVE_COLUMNS: ColumnDef<LeaveType>[] = [
  { accessorKey: "name", header: "Leave type", cell: bold },
  { accessorKey: "code", header: "Code" },
  {
    id: "paid",
    accessorFn: (t) => (t.paid ? "Paid" : "Unpaid"),
    header: "Pay",
    cell: ({ row }) => <StatusBadge tone={row.original.paid ? "success" : "warning"}>{row.original.paid ? "Paid" : "Unpaid"}</StatusBadge>,
  },
];
const LEAVE_EXCEL: ExcelColumn<LeaveType>[] = [
  { header: "Leave type", value: (t) => t.name, width: 24 },
  { header: "Code", value: (t) => t.code },
  { header: "Pay", value: (t) => (t.paid ? "Paid" : "Unpaid") },
];

export function LeaveTypeList(props: MasterListProps) {
  return (
    <RecordList
      {...props}
      title="Leave types"
      noun="leave type"
      emptyHint="Add the kinds of leave your company gives."
      query={useMaster("leaveTypes")}
      columns={LEAVE_COLUMNS}
      excelColumns={LEAVE_EXCEL}
      searchText={(t) => [t.name, t.code]}
      canManage
      remove={useDeleteMaster("leaveTypes")}
      deleteNote="It can no longer be chosen. Leave already entered with it stays as it is."
      renderForm={(record, onClose) => <LeaveTypeForm record={record} onClose={onClose} />}
    />
  );
}
