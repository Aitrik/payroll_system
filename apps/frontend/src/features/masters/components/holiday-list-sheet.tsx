import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { FormDialog } from "@/shared/components/form-dialog";
import { SegmentedControl } from "@/shared/components/segmented-control";
import { Button } from "@/shared/components/ui/button";
import { Checkbox } from "@/shared/components/ui/checkbox";
import { Input } from "@/shared/components/ui/input";
import { todayIso, weekdayName } from "@/shared/utils/format";
import { hasFestivalDates, indianHolidays } from "../constants/indian-holidays";
import { useAddHolidays, useMaster } from "../hooks/use-masters";
import { chosenHolidays, holidayYears } from "../service/holiday-list";

const formSchema = z.object({
  year: z.number(),
  rows: z.array(z.object({ name: z.string(), date: z.string(), chosen: z.boolean(), isPublic: z.boolean(), canMove: z.boolean().optional() })),
});
const valuesFor = (year: number) => ({ year, rows: indianHolidays(year).map((h) => ({ ...h, chosen: false })) });

/** Ticks holidays off a ready-made list, and adds them all at once. */
export function HolidayListSheet({ onClose }: { onClose: () => void }) {
  const { years, first } = holidayYears(todayIso());
  const { data: existing } = useMaster("holidays");
  const add = useAddHolidays();
  const form = useForm({ resolver: zodResolver(formSchema), defaultValues: valuesFor(first) });
  const { year, rows } = useWatch({ control: form.control }) as z.infer<typeof formSchema>;

  const nameOn = new Map(existing?.map((h) => [h.date, h.name]));
  const taken = new Set(nameOn.keys());
  const holidays = chosenHolidays(rows, taken);
  // An emptied or half typed date field gives "".
  const undated = rows.some((r) => r.chosen && !r.date);

  const group = (title: string, isPublic: boolean) => {
    const inGroup = rows.flatMap((row, index) => (row.isPublic === isPublic ? [{ row, index }] : []));
    const open = inGroup.filter(({ row }) => !taken.has(row.date));
    const all = open.length > 0 && open.every(({ row }) => row.chosen);
    return (
      <fieldset className="min-w-0">
        <div className="mb-1 flex items-center justify-between gap-2">
          <legend className="float-left text-sm font-semibold">{title}</legend>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={open.length === 0}
            onClick={() => open.forEach(({ index }) => form.setValue(`rows.${index}.chosen`, !all, { shouldDirty: true }))}
          >
            {all ? "Clear all" : "Select all"}
          </Button>
        </div>
        <ul className="divide-y rounded-lg border">
          {inGroup.map(({ row, index }) => {
            const already = nameOn.get(row.date);
            const id = `holiday-${year}-${index}`;
            return (
              <li key={id} className="flex items-center gap-3 px-3 py-2">
                <Controller
                  control={form.control}
                  name={`rows.${index}.chosen`}
                  render={({ field }) => (
                    <Checkbox id={id} checked={already ? false : field.value} disabled={!!already} onCheckedChange={(on) => field.onChange(on === true)} />
                  )}
                />
                <label htmlFor={id} className="min-w-0 flex-1 text-sm">
                  <span className="block font-medium">{row.name}</span>
                  <span className="text-muted-foreground block text-[13px]">
                    {already ? (already.includes(row.name) ? "Already added" : `Already a holiday: ${already}`) : row.date ? weekdayName(row.date) : "Choose the date"}
                    {!already && row.canMove && ", can move by a day with the moon"}
                  </span>
                </label>
                <Input type="date" aria-label={`Date of ${row.name}`} className="w-42 shrink-0 sm:w-38" {...form.register(`rows.${index}.date`)} />
              </li>
            );
          })}
        </ul>
      </fieldset>
    );
  };

  return (
    <FormDialog
      as="sheet"
      title="Add holidays from a list"
      description="Tick the ones your company gives. You can change a date before adding it."
      form={form}
      submitLabel={holidays.length === 0 ? "Add holidays" : `Add ${holidays.length} ${holidays.length === 1 ? "holiday" : "holidays"}`}
      submitDisabled={!existing || holidays.length === 0 || undated}
      pending={add.isPending}
      error={add.error}
      onClose={onClose}
      onSubmit={() => add.mutate(holidays, { onSuccess: onClose })}
    >
      <SegmentedControl
        label="Year"
        value={String(year)}
        onChange={(next) => form.reset(valuesFor(Number(next)))}
        options={years.map((y) => ({ value: String(y), label: String(y) }))}
      />
      {!hasFestivalDates(year) && (
        <p className="text-muted-foreground text-sm">
          Only holidays with a fixed date are listed for {year}. Add festivals such as Diwali with "Add holiday".
        </p>
      )}
      {group("Public holidays", true)}
      {group("More festivals and days", false)}
    </FormDialog>
  );
}
