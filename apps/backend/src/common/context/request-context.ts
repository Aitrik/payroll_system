import { AsyncLocalStorage } from "node:async_hooks";

export interface RequestContext {
  correlationId: string;
  userId?: bigint;
  companyId?: bigint;
  roles?: string[];
  ipAddress?: string;
}

export const requestContext = new AsyncLocalStorage<RequestContext>();

export function getRequestContext(): RequestContext | undefined {
  return requestContext.getStore();
}

export function requireRequestContext(): RequestContext {
  const ctx = requestContext.getStore();
  if (!ctx) {
    throw new Error("Request context is not available");
  }
  return ctx;
}

export function requireCompanyId(): bigint {
  const ctx = requireRequestContext();
  if (!ctx.companyId) {
    throw new Error("Company context is not set");
  }
  return ctx.companyId;
}

export function requireUserId(): bigint {
  const ctx = requireRequestContext();
  if (!ctx.userId) {
    throw new Error("User context is not set");
  }
  return ctx.userId;
}
