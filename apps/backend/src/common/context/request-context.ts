import { AsyncLocalStorage } from "node:async_hooks";
import type { SessionPermission } from "@payroll/shared";
import { ForbiddenError, UnauthorizedError } from "../errors/app-error.js";

export interface RequestContext {
  correlationId: string;
  userId?: bigint;
  companyId?: bigint;
  permissions?: readonly SessionPermission[];
  mustChangePassword?: boolean;
  ipAddress?: string;
}

export const requestContext = new AsyncLocalStorage<RequestContext>();

export const getRequestContext = (): RequestContext | undefined => requestContext.getStore();

/** The signed-in user and their company. They come from the session, never from the request itself. */
export function currentUser(): { userId: bigint; companyId: bigint } {
  const { userId, companyId } = getRequestContext() ?? {};
  if (!userId || !companyId) throw new UnauthorizedError("Not authenticated");
  return { userId, companyId };
}

export const currentCompanyId = (): bigint => currentUser().companyId;

/** Whether the signed-in person's role allows this. */
export const can = (permission: SessionPermission): boolean => getRequestContext()?.permissions?.includes(permission) ?? false;

/** Stops people from changing their own pay, record or attendance. Admins can: someone has to. */
export function refuseOwn(ownerUserId: bigint | null, what: string): void {
  if (ownerUserId === currentUser().userId && !can("access.manage")) {
    throw new ForbiddenError(`Only a company admin can change your own ${what}`);
  }
}
