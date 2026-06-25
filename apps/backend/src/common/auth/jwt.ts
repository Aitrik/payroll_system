import jwt from "jsonwebtoken";
import type { Env } from "../../config/env.js";
import { UnauthorizedError } from "../errors/app-error.js";

export interface AccessTokenPayload {
  sub: string;
  companyId: string;
  roles: string[];
}

export function signAccessToken(env: Env, payload: AccessTokenPayload): string {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_TTL as jwt.SignOptions["expiresIn"],
  });
}

export function verifyAccessToken(env: Env, token: string): AccessTokenPayload {
  try {
    return jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
  } catch {
    throw new UnauthorizedError("Invalid or expired access token");
  }
}

export function signRefreshToken(env: Env, payload: { sub: string; companyId: string; jti: string }): string {
  return jwt.sign(payload, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_TTL as jwt.SignOptions["expiresIn"],
  });
}

export function verifyRefreshToken(
  env: Env,
  token: string,
): { sub: string; companyId: string; jti: string } {
  try {
    return jwt.verify(token, env.JWT_REFRESH_SECRET) as { sub: string; companyId: string; jti: string };
  } catch {
    throw new UnauthorizedError("Invalid or expired refresh token");
  }
}

export function parseDurationToMs(duration: string): number {
  const match = /^(\d+)([smhd])$/.exec(duration);
  if (!match) {
    return 15 * 60 * 1000;
  }
  const value = Number(match[1]);
  const unit = match[2];
  switch (unit) {
    case "s":
      return value * 1000;
    case "m":
      return value * 60 * 1000;
    case "h":
      return value * 60 * 60 * 1000;
    case "d":
      return value * 24 * 60 * 60 * 1000;
    default:
      return 15 * 60 * 1000;
  }
}
