import type { Request, Response } from "express";
import { z } from "zod";
import {
  registerRequestSchema,
  loginRequestSchema,
  mfaEnrollVerifySchema,
} from "@payroll/shared";
import type { AuthService } from "./auth.service.js";
import type { Env } from "../config/env.js";
import { setAuthCookies, clearAuthCookies } from "../common/auth/cookies.js";
import { logoSchema } from "../company/logo.js";
import { currentUser, getRequestContext } from "../common/context/request-context.js";

const registerSchema = registerRequestSchema.extend({ companyLogo: logoSchema.nullish() });
const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(8).max(128),
});

export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly env: Env,
  ) {}

  register = async (req: Request, res: Response): Promise<void> => {
    const body = registerSchema.parse(req.body);
    const result = await this.authService.register(body, req.ip);
    res.status(201).json(result);
  };

  login = async (req: Request, res: Response): Promise<void> => {
    const body = loginRequestSchema.parse(req.body);
    const { response, accessToken, refreshToken } = await this.authService.login(body, req.ip);
    setAuthCookies(this.env, res, accessToken, refreshToken);
    res.json(response);
  };

  refresh = async (req: Request, res: Response): Promise<void> => {
    const refreshToken = req.cookies?.[this.env.COOKIE_REFRESH_NAME];
    const { accessToken, refreshToken: newRefresh } = await this.authService.refresh(refreshToken);
    setAuthCookies(this.env, res, accessToken, newRefresh);
    res.json({ ok: true });
  };

  logout = async (req: Request, res: Response): Promise<void> => {
    const ctx = getRequestContext();
    const refreshToken = req.cookies?.[this.env.COOKIE_REFRESH_NAME];
    await this.authService.logout(refreshToken, ctx?.companyId, ctx?.userId);
    clearAuthCookies(this.env, res);
    res.json({ ok: true });
  };

  me = async (_req: Request, res: Response): Promise<void> => {
    const { companyId, userId } = currentUser();
    const result = await this.authService.me(companyId, userId);
    res.json(result);
  };

  changePassword = async (req: Request, res: Response): Promise<void> => {
    const { companyId, userId } = currentUser();
    const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);
    const { response, accessToken, refreshToken } = await this.authService.changePassword(companyId, userId, currentPassword, newPassword);
    setAuthCookies(this.env, res, accessToken, refreshToken);
    res.json(response);
  };

  mfaEnroll = async (_req: Request, res: Response): Promise<void> => {
    const { companyId, userId } = currentUser();
    const result = await this.authService.enrollMfa(companyId, userId);
    res.json(result);
  };

  mfaVerify = async (req: Request, res: Response): Promise<void> => {
    const { companyId, userId } = currentUser();
    const body = mfaEnrollVerifySchema.parse(req.body);
    await this.authService.verifyMfaEnrollment(companyId, userId, body.totpCode);
    res.json({ ok: true });
  };
}
