import { z } from "zod";

export const userSchema = z.object({
  id: z.string(),
  email: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  roleName: z.string(),
  /** What their role allows. The names are in the shared package. */
  permissions: z.array(z.string()),
  companyId: z.string(),
  companyName: z.string(),
  /** A small PNG as a data URL. */
  companyLogo: z.string().nullable(),
  companyAddress: z.string().nullable(),
  mfaEnabled: z.boolean(),
  mustChangePassword: z.boolean(),
});
export const sessionSchema = z.object({ user: userSchema });
export type SessionUser = z.infer<typeof userSchema>;

export const mfaEnrollSchema = z.object({ secret: z.string(), otpauthUrl: z.string(), qrCodeDataUrl: z.string() });

export const totpCodeSchema = z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code");

export const loginFormSchema = z.object({
  email: z.string().trim().email("Enter a valid email"),
  password: z.string().min(1, "Enter your password"),
  // Filled in only after the backend asks for it.
  totpCode: z.union([z.literal(""), totpCodeSchema]),
});
export type LoginForm = z.output<typeof loginFormSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password"),
    newPassword: z.string().min(8, "Use at least 8 characters").max(128),
    confirmPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, { path: ["confirmPassword"], message: "The passwords don't match" })
  .refine((v) => v.newPassword !== v.currentPassword, { path: ["newPassword"], message: "Choose one you aren't using now" });
export type ChangePasswordForm = z.output<typeof changePasswordSchema>;

export const registerFormSchema = z
  .object({
    companyName: z.string().trim().min(2, "Enter your company name").max(200),
    companyLogo: z.string().nullable(),
    firstName: z.string().trim().min(1, "Enter your first name").max(100),
    lastName: z.string().trim().min(1, "Enter your last name").max(100),
    email: z.string().trim().email("Enter a valid email"),
    password: z.string().min(8, "Use at least 8 characters").max(128),
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, { path: ["confirmPassword"], message: "The passwords don't match" });
export type RegisterForm = z.output<typeof registerFormSchema>;
