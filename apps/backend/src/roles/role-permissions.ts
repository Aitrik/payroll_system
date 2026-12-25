import type { RoleKind } from "@prisma/client";
import { completePermissions, PERMISSIONS, type SessionPermission } from "@payroll/shared";

/** What a role allows. Admins can do everything, including what is added to the app later. */
export function permissionsOf({ kind, permissions }: { kind: RoleKind; permissions: string[] }): SessionPermission[] {
  return kind === "admin" ? [...PERMISSIONS, "access.manage"] : completePermissions(permissions);
}
