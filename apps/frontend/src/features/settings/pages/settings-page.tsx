import { ROLE_LABELS, type Role } from "@/config/permissions";
import { useCan, useCurrentUser } from "@/features/auth";
import { DeductionSettingsPanel } from "@/features/deductions";
import { DetailList } from "@/shared/components/detail-list";
import { Page } from "@/shared/components/page";
import { Panel } from "@/shared/components/panel";
import { SegmentedControl } from "@/shared/components/segmented-control";
import { useUiStore, type Theme } from "@/store/ui.store";
import { CompanyAddressPanel } from "../components/company-address-panel";
import { CompanyLogoPanel } from "../components/company-logo-panel";
import { MfaPanel } from "../components/mfa-panel";
import { PasswordPanel } from "../components/password-panel";

const THEMES: { value: Theme; label: string }[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "Same as device" },
];

export default function SettingsPage() {
  const user = useCurrentUser();
  const can = useCan();
  const { theme, setTheme } = useUiStore();
  return (
    <Page title="Settings" description="Your account and how the app looks.">
      <div className="max-w-2xl space-y-4">
        <Panel title="Your account">
          <DetailList
            items={[
              { label: "Company", value: user.companyName },
              { label: "Name", value: `${user.firstName} ${user.lastName}` },
              { label: "Email", value: user.email },
              { label: "Role", value: ROLE_LABELS[user.role as Role] ?? user.role },
            ]}
          />
        </Panel>
        {can("company.manage") && (
          <>
            <CompanyLogoPanel />
            <CompanyAddressPanel />
          </>
        )}
        <PasswordPanel />
        <MfaPanel />
        {can("payroll.settings") && <DeductionSettingsPanel />}
        <Panel title="Appearance">
          <SegmentedControl label="Theme" value={theme} onChange={setTheme} options={THEMES} />
        </Panel>
      </div>
    </Page>
  );
}
