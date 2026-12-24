import { useCurrentUser, useSaveCompanyLogo } from "@/features/auth";
import { LogoPicker } from "@/shared/components/logo-picker";
import { Panel } from "@/shared/components/panel";

export function CompanyLogoPanel() {
  const { companyLogo } = useCurrentUser();
  const save = useSaveCompanyLogo();
  // Shows the new logo while it is being saved, and the old one again if that fails.
  const shown = save.isPending ? save.variables : companyLogo;
  return (
    <Panel title="Company logo" description="Everyone in your company sees it.">
      <LogoPicker value={shown} disabled={save.isPending} onChange={(logo) => save.mutate(logo)} />
    </Panel>
  );
}
