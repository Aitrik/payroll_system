import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useMaster } from "@/features/masters";
import { FormDialog } from "@/shared/components/form-dialog";
import { SelectField, TextField } from "@/shared/components/form-fields";
import { formatDate, formatTime } from "@/shared/utils/format";
import { useChangeDays } from "../hooks/use-attendance";
import { changeFormSchema, type ChangeForm, type PersonAttendance, type StaffDay } from "../schemas/attendance.schemas";

type Person = Pick<PersonAttendance, "id" | "name" | "employeeCode">;

const STATUSES: { value: ChangeForm["status"]; label: string }[] = [
  { value: "present", label: "Present" },
  { value: "half_day", label: "Half day" },
  { value: "leave", label: "On leave" },
  { value: "absent", label: "Absent" },
  { value: "auto", label: "Go by their check-in" },
];

interface ChangeDaysDialogProps {
  /** Whose days. Empty means choosing one person here. */
  people: Person[];
  /** To choose from. */
  everyone: Person[];
  date: string;
  /** What is there now, when it's about one person's day. */
  day?: StaffDay;
  onClose: () => void;
}

const isMark = (status: string): status is Exclude<ChangeForm["status"], "auto"> => ["present", "half_day", "absent", "leave"].includes(status);

export function ChangeDaysDialog({ people, everyone, date, day, onClose }: ChangeDaysDialogProps) {
  const change = useChangeDays();
  const { data: leaveTypes = [] } = useMaster("leaveTypes");
  const statusNow: ChangeForm["status"] = !day ? "leave" : day.marked && isMark(day.status) ? day.status : "auto";
  const form = useForm({
    resolver: zodResolver(changeFormSchema),
    defaultValues: {
      // With several people chosen, the field isn't shown.
      employeeId: people[0]?.id ?? "",
      from: date,
      to: date,
      status: statusNow,
      leaveTypeId: day?.leaveType?.id ?? "",
      checkIn: day?.checkIn ?? "",
      checkOut: day?.checkOut ?? "",
      note: day?.note ?? "",
    },
  });
  const [status, from, to] = form.watch(["status", "from", "to"]);
  const showTimes = !!day && from === to && from === date;
  const showLeave = status === "leave" || status === "half_day";
  // A leave type that was deleted since then stays on days that already have it.
  const types = day?.leaveType && !leaveTypes.some((t) => t.id === day.leaveType?.id) ? [...leaveTypes, day.leaveType] : leaveTypes;

  const submit = (values: ChangeForm) =>
    change.mutate(
      {
        employeeIds: people.length > 0 ? people.map((p) => p.id) : [values.employeeId],
        from: values.from,
        to: values.to,
        status: values.status,
        leaveTypeId: showLeave ? values.leaveTypeId || null : null,
        note: values.status === "auto" ? null : values.note || null,
        ...(showTimes && values.checkIn !== (day.checkIn ?? "") && { checkIn: values.checkIn || null }),
        ...(showTimes && values.checkOut !== (day.checkOut ?? "") && { checkOut: values.checkOut || null }),
      },
      { onSuccess: onClose },
    );

  return (
    <FormDialog
      title={people.length === 1 ? people[0].name : people.length > 1 ? `Attendance of ${people.length} people` : "Enter leave or correct days"}
      description={day ? describeNow(day) : "For one day or several. Days off and holidays in between are skipped."}
      form={form}
      submitLabel="Save"
      pending={change.isPending}
      error={change.error}
      onClose={onClose}
      onSubmit={submit}
    >
      {people.length === 0 && (
        <SelectField
          control={form.control}
          name="employeeId"
          label="Employee"
          placeholder="Choose an employee"
          options={everyone.map((p) => ({ value: p.id, label: `${p.name} (${p.employeeCode})` }))}
        />
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField control={form.control} name="from" label="From" type="date" />
        <TextField control={form.control} name="to" label="To" type="date" />
        <SelectField control={form.control} name="status" label="Count as" options={STATUSES} />
        {showLeave && (
          <SelectField
            control={form.control}
            name="leaveTypeId"
            label="Leave type"
            optional={status === "half_day"}
            noneLabel={status === "half_day" ? "None, half a day unpaid" : undefined}
            placeholder="Choose a type"
            options={types.map((t) => ({ value: t.id, label: `${t.name} · ${t.paid ? "paid" : "unpaid"}` }))}
          />
        )}
        {showTimes && (
          <>
            <TextField control={form.control} name="checkIn" label="Checked in" type="time" optional />
            <TextField control={form.control} name="checkOut" label="Checked out" type="time" optional />
          </>
        )}
      </div>
      {status === "auto" ? (
        <p className="text-muted-foreground text-sm">Removes the correction. Days without a check-in count as absent, except days off and holidays.</p>
      ) : (
        <TextField control={form.control} name="note" label="Note" placeholder="For example, forgot to check in" maxLength={200} optional />
      )}
    </FormDialog>
  );
}

function describeNow(day: StaffDay): string {
  const times = day.checkIn ? ` In at ${formatTime(day.checkIn)}${day.checkOut ? `, out at ${formatTime(day.checkOut)}` : ", not checked out"}.` : " No check-in.";
  const changed = day.changedBy ? ` Changed by ${day.changedBy} on ${formatDate(day.changedAt)}.` : "";
  return `${formatDate(day.date)}.${times}${changed}`;
}
