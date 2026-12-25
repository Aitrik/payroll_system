import { z } from "zod";
import type { SessionPermission } from "../permissions.js";

export const registerRequestSchema = z.object({
  companyName: z.string().min(2).max(200),
  timezone: z.string().default("Asia/Kolkata"),
  adminEmail: z.string().email(),
  adminPassword: z.string().min(8).max(128),
  adminFirstName: z.string().min(1).max(100),
  adminLastName: z.string().min(1).max(100),
});

export const loginRequestSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  totpCode: z.string().length(6).optional(),
});

export const mfaEnrollVerifySchema = z.object({
  totpCode: z.string().length(6),
});

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
});

export type RegisterRequest = z.infer<typeof registerRequestSchema>;
export type LoginRequest = z.infer<typeof loginRequestSchema>;
export type MfaEnrollVerifyRequest = z.infer<typeof mfaEnrollVerifySchema>;
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;
export type ApiError = z.infer<typeof apiErrorSchema>;

export interface AuthUserResponse {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  /** Shown to people. What they can do is in `permissions`. */
  roleName: string;
  permissions: SessionPermission[];
  companyId: string;
  companyName: string;
  /** A small PNG as a data URL. */
  companyLogo: string | null;
  companyAddress: string | null;
  mfaEnabled: boolean;
  mustChangePassword: boolean;
}

export interface AuthSuccessResponse {
  user: AuthUserResponse;
}

export interface MfaEnrollResponse {
  secret: string;
  otpauthUrl: string;
  qrCodeDataUrl: string;
}
