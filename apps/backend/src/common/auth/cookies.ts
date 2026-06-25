import type { Response } from "express";
import type { Env } from "../../config/env.js";
import { parseDurationToMs } from "../auth/jwt.js";

const isProduction = process.env.NODE_ENV === "production";

export function setAuthCookies(
  env: Env,
  res: Response,
  accessToken: string,
  refreshToken: string,
): void {
  const accessMaxAge = parseDurationToMs(env.JWT_ACCESS_TTL);
  const refreshMaxAge = parseDurationToMs(env.JWT_REFRESH_TTL);

  res.cookie(env.COOKIE_ACCESS_NAME, accessToken, {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/",
    maxAge: accessMaxAge,
  });

  res.cookie(env.COOKIE_REFRESH_NAME, refreshToken, {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/auth",
    maxAge: refreshMaxAge,
  });
}

export function clearAuthCookies(env: Env, res: Response): void {
  res.clearCookie(env.COOKIE_ACCESS_NAME, { path: "/" });
  res.clearCookie(env.COOKIE_REFRESH_NAME, { path: "/auth" });
}
