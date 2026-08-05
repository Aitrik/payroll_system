import type { Request, Response } from "express";
import type { Env } from "../config/env.js";
import type { DbClient } from "../common/database/prisma.js";
import { withBypassRls } from "../common/database/prisma.js";
import { setAuthCookies } from "../common/auth/cookies.js";
import { AuthService } from "./auth.service.js";
import { logger } from "../common/logger.js";

function googleAuthUrl(env: Env): string {
  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID!,
    redirect_uri: env.GOOGLE_CALLBACK_URL,
    response_type: "code",
    scope: "openid email profile",
    access_type: "offline",
    prompt: "select_account",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

async function exchangeCode(env: Env, code: string): Promise<{ email: string; given_name: string; family_name: string }> {
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID!,
      client_secret: env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: env.GOOGLE_CALLBACK_URL,
      grant_type: "authorization_code",
    }),
  });

  if (!tokenRes.ok) {
    const body = await tokenRes.text().catch(() => "");
    throw new Error(`Failed to exchange Google code: ${tokenRes.status} ${body}`);
  }
  const { access_token } = await tokenRes.json() as { access_token: string };

  const userRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
    headers: { Authorization: `Bearer ${access_token}` },
  });

  if (!userRes.ok) {
    const body = await userRes.text().catch(() => "");
    throw new Error(`Failed to fetch Google user info: ${userRes.status} ${body}`);
  }
  return userRes.json() as Promise<{ email: string; given_name: string; family_name: string }>;
}

export function createGoogleOAuthHandlers(env: Env, db: DbClient, authService: AuthService) {
  const redirect = (res: Response, path: string) => res.redirect(`${env.FRONTEND_URL}${path}`);

  const authorize = (_req: Request, res: Response): void => {
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
      res.status(501).json({ error: { code: "GOOGLE_NOT_CONFIGURED", message: "Google OAuth is not configured" } });
      return;
    }
    res.redirect(googleAuthUrl(env));
  };

  const callback = async (req: Request, res: Response): Promise<void> => {
    const { code, error } = req.query as Record<string, string>;

    if (error || !code) {
      redirect(res, "/login?error=google_cancelled");
      return;
    }

    try {
      const googleUser = await exchangeCode(env, code);

      // Find user by email across all tenants (bypass RLS)
      const user = await withBypassRls(db, async (tx) =>
        tx.user.findFirst({
          where: { email: googleUser.email },
          select: { id: true, companyId: true, role: true, status: true },
        }),
      );

      if (!user) {
        redirect(res, `/login?error=google_not_registered&email=${encodeURIComponent(googleUser.email)}`);
        return;
      }

      if (user.status !== "active") {
        redirect(res, "/login?error=account_inactive");
        return;
      }

      const { accessToken, refreshToken } = await authService.issueTokens(user.companyId, user.id, user.role);
      setAuthCookies(env, res, accessToken, refreshToken);
      redirect(res, "/");
    } catch (err) {
      logger.warn({ err }, "Google OAuth callback failed");
      const message = err instanceof Error ? err.message : "Unknown Google OAuth error";

      if (message.includes("Failed to exchange Google code")) {
        redirect(res, "/login?error=google_exchange_failed");
        return;
      }

      if (message.includes("Failed to fetch Google user info")) {
        redirect(res, "/login?error=google_userinfo_failed");
        return;
      }

      redirect(res, "/login?error=google_failed");
    }
  };

  return { authorize, callback };
}
