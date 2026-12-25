import { zodResolver } from "@hookform/resolvers/zod";
import { useController, useForm, type Control } from "react-hook-form";
import type { z } from "zod";
import { FormError } from "@/shared/components/form-error";
import { SelectField, SwitchField, TextField } from "@/shared/components/form-fields";
import { Panel } from "@/shared/components/panel";
import { ErrorState } from "@/shared/components/states";
import { Button } from "@/shared/components/ui/button";
import { Checkbox } from "@/shared/components/ui/checkbox";
import { Form } from "@/shared/components/ui/form";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { todayIso } from "@/shared/utils/format";
import { useSaveSetup, useSetup } from "../hooks/use-masters";
import { codeFormSchema, weekFormSchema, type Setup } from "../schemas/masters.schemas";

const WEEK = [1, 2, 3, 4, 5, 6, 0];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function SetupPanel({ title, description, form: SetupForm }: { title: string; description: string; form: (props: { setup: Setup }) => React.ReactNode }) {
  const { data, error, refetch } = useSetup();
  return (
    <Panel title={title} description={description} className="max-w-2xl">
      {error && !data ? <ErrorState error={error} onRetry={refetch} /> : data ? <SetupForm setup={data} /> : <Skeleton className="h-40 w-full" />}
    </Panel>
  );
}

export const WeekPanel = () => (
  <SetupPanel title="Attendance and days off" description="Employees check in and out on their dashboard." form={WeekForm} />
);
export const EmployeeCodePanel = () => (
  <SetupPanel title="Employee codes" description="Given to new employees, unless you type a code yourself when adding someone." form={CodeForm} />
);

function WeekForm({ setup }: { setup: Setup }) {
  const save = useSaveSetup();
  const form = useForm({
    resolver: zodResolver(weekFormSchema),
    defaultValues: {
      attendanceOn: setup.attendanceFrom !== null,
      attendanceFrom: setup.attendanceFrom ?? todayIso(),
      daysOff: setup.daysOff,
      alternateSaturdaysOff: setup.alternateSaturdaysOff,
    },
  });
  const [on, daysOff] = form.watch(["attendanceOn", "daysOff"]);
  return (
    <Form {...form}>
      <form
        noValidate
        className="space-y-4"
        onSubmit={form.handleSubmit(({ attendanceOn, attendanceFrom, ...week }) =>
          save.mutate({ ...week, attendanceFrom: attendanceOn ? attendanceFrom : null }),
        )}
      >
        <FormError error={save.error} />
        <SwitchField
          control={form.control}
          name="attendanceOn"
          label="Use attendance"
          hint="Adds Check in and Check out for employees. Turning it off keeps what was recorded."
        />
        {on && (
          <TextField
            control={form.control}
            name="attendanceFrom"
            label="Count from"
            type="date"
            hint="Working days without a check-in count as absent from this date on, so start on a day everyone knows about it."
          />
        )}
        <DaysOff control={form.control} />
        {!daysOff.includes(6) && (
          <SwitchField control={form.control} name="alternateSaturdaysOff" label="2nd and 4th Saturday off" />
        )}
        <Button type="submit" size="sm" loading={save.isPending}>
          Save
        </Button>
      </form>
    </Form>
  );
}

function DaysOff({ control }: { control: Control<z.input<typeof weekFormSchema>, unknown, z.output<typeof weekFormSchema>> }) {
  const { field, fieldState } = useController({ control, name: "daysOff" });
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">Weekly days off</legend>
      <div className="flex flex-wrap gap-x-5 gap-y-2.5">
        {WEEK.map((day) => (
          <label key={day} className="flex cursor-pointer items-center gap-2 text-sm">
            <Checkbox
              checked={field.value.includes(day)}
              onCheckedChange={(checked) => field.onChange(checked ? [...field.value, day] : field.value.filter((d) => d !== day))}
            />
            {DAY_NAMES[day]}
          </label>
        ))}
      </div>
      {fieldState.error && <p className="text-destructive mt-2 text-sm">{fieldState.error.message}</p>}
    </fieldset>
  );
}

function CodeForm({ setup }: { setup: Setup }) {
  const save = useSaveSetup();
  const form = useForm({
    resolver: zodResolver(codeFormSchema),
    defaultValues: { employeeCodePrefix: setup.employeeCodePrefix, employeeCodeDigits: String(setup.employeeCodeDigits) },
  });
  return (
    <Form {...form}>
      <form noValidate className="space-y-4" onSubmit={form.handleSubmit((values) => save.mutate(values))}>
        <FormError error={save.error} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField control={form.control} name="employeeCodePrefix" label="Starts with" maxLength={10} hint="Such as EMP or KMP-. It can be empty." className="[&_input]:uppercase" />
          <SelectField
            control={form.control}
            name="employeeCodeDigits"
            label="Number of digits"
            options={[1, 2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: `${n} (${"1".padStart(n, "0")})` }))}
          />
        </div>
        <p className="text-muted-foreground text-sm">
          The next employee gets <span className="text-foreground font-medium">{setup.nextEmployeeCode}</span>.
        </p>
        <Button type="submit" size="sm" loading={save.isPending}>
          Save
        </Button>
      </form>
    </Form>
  );
}
