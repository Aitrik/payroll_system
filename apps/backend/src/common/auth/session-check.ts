import type { SessionPermission } from "@payroll/shared";
import { permissionsOf } from "../../roles/role-permissions.js";
import type { DbClient } from "../database/prisma.js";
import { withBypassRls } from "../database/prisma.js";
import { UnauthorizedError } from "../errors/app-error.js";
import type { AccessTokenPayload } from "./jwt.js";

/**
 * A signed token alone can't say that a login was turned off or its password reset, nor what
 * their role allows now, so each request also checks the account. The answer is kept briefly to save a database trip.
 */
const CACHE_MS = 15_000;

interface Account {
  permissions: SessionPermission[];
  active: boolean;
  mustChangePassword: boolean;
  sessionsFrom: number;
}
const cache = new Map<string, { account: Account | null; until: number }>();

async function findAccount(db: DbClient, userId: string, companyId: string): Promise<Account | null> {
  const user = await withBypassRls(db, (tx) =>
    tx.user.findFirst({
      where: { id: BigInt(userId), companyId: BigInt(companyId) },
      select: { role: { select: { kind: true, permissions: true } }, status: true, mustChangePassword: true, sessionsFrom: true },
    }),
  );
  return (
    user && {
      permissions: permissionsOf(user.role),
      active: user.status !== "inactive",
      mustChangePassword: user.mustChangePassword,
      sessionsFrom: user.sessionsFrom?.getTime() ?? 0,
    }
  );
}

/** The account behind an access token, or an error when its session has ended. */
export async function checkSession(db: DbClient, token: AccessTokenPayload & { iat?: number }): Promise<Account> {
  let entry = cache.get(token.sub);
  if (!entry || entry.until < Date.now()) {
    entry = { account: await findAccount(db, token.sub, token.companyId), until: Date.now() + CACHE_MS };
    if (cache.size > 10_000) cache.clear();
    cache.set(token.sub, entry);
  }
  const { account } = entry;
  // Tokens carry whole seconds.
  if (!account?.active || (token.iat ?? 0) < Math.floor(account.sessionsFrom / 1000)) {
    throw new UnauthorizedError("Your session has ended. Sign in again.");
  }
  return account;
}

/** Call after changing a login, so the change counts from the next request. */
export const forgetSession = (userId: bigint): void => void cache.delete(userId.toString());
