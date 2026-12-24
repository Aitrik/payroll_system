import { env } from "@/config/env";
import { ENDPOINTS, toApiError } from "@/shared/api";
import { authApi } from "../api/auth.api";
import type { ChangePasswordForm, LoginForm, RegisterForm, SessionUser } from "../schemas/auth.schemas";

export const authService = {
  /** The signed-in user, or null when nobody is. */
  async getSession(): Promise<SessionUser | null> {
    try {
      return (await authApi.me()).user;
    } catch (error) {
      if (toApiError(error).status === 401) return null;
      throw error;
    }
  },

  async login({ email, password, totpCode }: LoginForm): Promise<SessionUser> {
    return (await authApi.login({ email, password, ...(totpCode && { totpCode }) })).user;
  },

  /** Creates the company with its first admin, then signs them in. */
  async register(form: RegisterForm): Promise<SessionUser> {
    await authApi.register({
      companyName: form.companyName,
      companyLogo: form.companyLogo,
      adminEmail: form.email,
      adminPassword: form.password,
      adminFirstName: form.firstName,
      adminLastName: form.lastName,
    });
    return authService.login({ email: form.email, password: form.password, totpCode: "" });
  },

  async changePassword({ currentPassword, newPassword }: ChangePasswordForm): Promise<SessionUser> {
    return (await authApi.changePassword({ currentPassword, newPassword })).user;
  },

  saveCompanyLogo: authApi.saveCompanyLogo,
  saveCompanyAddress: authApi.saveCompanyAddress,
  logout: authApi.logout,
  enrollMfa: authApi.enrollMfa,
  verifyMfa: authApi.verifyMfa,

  googleUrl: `${env.apiUrl}${ENDPOINTS.auth.google}`,

  needsMfaCode(error: unknown): boolean {
    return !!(toApiError(error).details as { mfaRequired?: boolean } | undefined)?.mfaRequired;
  },
};

/** Where to go after signing in. Only pages of this site, never another address. */
export function safeNextPath(next: string | null): string {
  if (!next || !next.startsWith("/") || /^\/[/\\]/.test(next)) return "/";
  return next;
}
