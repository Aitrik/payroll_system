import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useCurrentUser, useSaveCompanyAddress } from "@/features/auth";
import { FormError } from "@/shared/components/form-error";
import { TextAreaField } from "@/shared/components/form-fields";
import { Panel } from "@/shared/components/panel";
import { Button } from "@/shared/components/ui/button";
import { Form } from "@/shared/components/ui/form";

const schema = z.object({
  address: z
    .string()
    .trim()
    .max(300, "Use at most 300 characters")
    .refine((v) => v.split("\n").filter((line) => line.trim()).length <= 4, "Use at most 4 lines"),
});

export function CompanyAddressPanel() {
  const { companyAddress } = useCurrentUser();
  const save = useSaveCompanyAddress();
  // `values` puts the saved address back in the form, tidied up by the backend.
  const form = useForm({ resolver: zodResolver(schema), values: { address: companyAddress ?? "" } });
  return (
    <Panel title="Company address" description="Printed on payslips, under the company name.">
      <Form {...form}>
        <form noValidate className="space-y-4" onSubmit={form.handleSubmit(({ address }) => save.mutate(address))}>
          <FormError error={save.error} />
          <TextAreaField control={form.control} name="address" label="Address" hint="Up to 4 lines, printed as you type them." optional />
          <Button type="submit" size="sm" loading={save.isPending}>
            Save address
          </Button>
        </form>
      </Form>
    </Panel>
  );
}
