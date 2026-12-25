import { completePermissions, includedIn, type Permission } from "@payroll/shared";
import { useId } from "react";
import { useController, type Control } from "react-hook-form";
import { Checkbox } from "@/shared/components/ui/checkbox";
import { PERMISSION_GROUPS } from "../constants/permission-groups";
import type { RoleForm } from "../schemas/role.schemas";

/** Ticking "edit" ticks "see" too, and "see" then can't be unticked on its own. */
export function PermissionList({ control }: { control: Control<RoleForm> }) {
  const id = useId();
  const { field, fieldState } = useController({ control, name: "permissions" });
  const chosen = field.value;
  const neededBy = (permission: Permission) => chosen.some((p) => includedIn(p).includes(permission));
  const toggle = (permission: Permission, on: boolean) =>
    field.onChange(on ? completePermissions([...chosen, permission]) : chosen.filter((p) => p !== permission));

  return (
    <div className="space-y-5">
      {fieldState.error && (
        <p role="alert" className="text-destructive text-sm">
          {fieldState.error.message}
        </p>
      )}
      {PERMISSION_GROUPS.map((group) => (
        <fieldset key={group.title} className="border-t pt-4">
          <legend className="float-left mb-3 w-full text-sm font-semibold">{group.title}</legend>
          <div className="clear-both space-y-3">
            {group.items.map(({ value, label, hint }) => (
              <div key={value} className="flex items-start gap-2.5">
                <Checkbox
                  id={`${id}-${value}`}
                  className="mt-0.5"
                  checked={chosen.includes(value)}
                  disabled={neededBy(value)}
                  aria-describedby={hint ? `${id}-${value}-hint` : undefined}
                  onCheckedChange={(checked) => toggle(value, !!checked)}
                />
                <div>
                  <label htmlFor={`${id}-${value}`} className="cursor-pointer text-sm font-medium">
                    {label}
                  </label>
                  {hint && (
                    <p id={`${id}-${value}-hint`} className="text-muted-foreground text-[13px]">
                      {hint}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
