import { z } from "zod";
import { apiCommand, apiRequest, ENDPOINTS } from "@/shared/api";
import { mfaEnrollSchema, sessionSchema } from "../schemas/auth.schemas";

export const authApi = {
  me: () => apiRequest({ url: ENDPOINTS.auth.me }, sessionSchema),
  login: (body: { email: string; password: string; totpCode?: string }) =>
    apiRequest({ url: ENDPOINTS.auth.login, method: "POST", data: body }, sessionSchema),
  register: (body: {
    companyName: string;
    companyLogo: string | null;
    adminEmail: string;
    adminPassword: string;
    adminFirstName: string;
    adminLastName: string;
  }) => apiRequest({ url: ENDPOINTS.auth.register, method: "POST", data: body }, z.unknown()),
  saveCompanyLogo: (logo: string | null) =>
    apiRequest({ url: ENDPOINTS.company.logo, method: "PUT", data: { logo } }, z.object({ logo: z.string().nullable() })),
  saveCompanyAddress: (address: string) =>
    apiRequest({ url: ENDPOINTS.company.address, method: "PUT", data: { address } }, z.object({ address: z.string().nullable() })),
  logout: () => apiCommand({ url: ENDPOINTS.auth.logout, method: "POST" }),
  changePassword: (body: { currentPassword: string; newPassword: string }) =>
    apiRequest({ url: ENDPOINTS.auth.changePassword, method: "POST", data: body }, sessionSchema),
  enrollMfa: () => apiRequest({ url: ENDPOINTS.auth.mfaEnroll, method: "POST" }, mfaEnrollSchema),
  verifyMfa: (totpCode: string) =>
    apiCommand({ url: ENDPOINTS.auth.mfaVerify, method: "POST", data: { totpCode } }),
};
