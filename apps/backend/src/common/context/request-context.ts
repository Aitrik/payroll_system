import { AsyncLocalStorage } from "node:async_hooks";
import { UnauthorizedError } from "../errors/app-error.js";

export interface RequestContext {
  correlationId: string;
  userId?: bigint;
  companyId?: bigint;
  roles?: string[];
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
