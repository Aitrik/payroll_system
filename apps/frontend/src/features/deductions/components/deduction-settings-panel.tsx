import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { FormError } from "@/shared/components/form-error";
import { SelectField, SwitchField } from "@/shared/components/form-fields";
import { Panel } from "@/shared/components/panel";
import { ErrorState } from "@/shared/components/states";
import { Button } from "@/shared/components/ui/button";
import { Form } from "@/shared/components/ui/form";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { useDeductionSettings, useSaveDeductionSettings } from "../hooks/use-deductions";
import { settingsFormSchema, type DeductionSettings } from "../schemas/deduction.schemas";

export function DeductionSettingsPanel() {
  const { data, error, refetch } = useDeductionSettings();
  return (
    <Panel title="Payroll deductions" description="Choose what this company deducts. PF is set with each person's salary.">
      {error ? <ErrorState error={error} onRetry={refetch} /> : data ? <SettingsForm settings={data} /> : <Skeleton className="h-52 w-full" />}
    </Panel>
  );
}

function SettingsForm({ settings }: { settings: DeductionSettings }) {
  const save = useSaveDeductionSettings();
  const form = useForm({
    resolver: zodResolver(settingsFormSchema),
    defaultValues: {
      esiEnabled: settings.esiEnabled,
      tdsEnabled: settings.tdsEnabled,
      professionalTaxState: settings.professionalTaxState ?? "",
    },
  });
  return (
    <Form {...form}>
      <form noValidate className="space-y-4" onSubmit={form.handleSubmit((values) => save.mutate(values))}>
        <FormError error={save.error} />
        <SwitchField
          control={form.control}
          name="esiEnabled"
          label="ESI"
          hint="0.75% of gross pay, for people whose full monthly pay is ₹21,000 or less. Turn on if you're registered with ESIC."
        />
        <SwitchField
          control={form.control}
          name="tdsEnabled"
          label="Income tax (TDS)"
          hint="Worked out for each person under the new tax regime. You can set a fixed amount on their page instead."
        />
        <SelectField
          control={form.control}
          name="professionalTaxState"
          label="Professional tax"
          noneLabel="Don't deduct"
          placeholder="Don't deduct"
          options={settings.states.map((s) => ({ value: s.code, label: s.name }))}
          hint="The state most people work in. If yours isn't listed, add it as a fixed deduction under Salary structure."
        />
        <p className="bg-info-soft text-info rounded-lg px-3 py-2.5 text-sm">
          Ask your accountant to check the first month's figures before you confirm it.
        </p>
        <Button type="submit" size="sm" loading={save.isPending}>
          Save
        </Button>
      </form>
    </Form>
  );
}
