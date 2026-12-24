import { z } from "zod";
import { apiRequest, ENDPOINTS } from "@/shared/api";
import { loginSchema, type LoginTarget } from "../schemas/login.schemas";

const urls = ({ type, id }: LoginTarget) => (type === "employee" ? ENDPOINTS.employees.login(id) : ENDPOINTS.users.login(id));

export const loginsApi = {
  ofEmployee: (id: string) => apiRequest({ url: ENDPOINTS.employees.login(id).detail }, loginSchema),
  resetPassword: (target: LoginTarget) =>
    apiRequest({ url: urls(target).resetPassword, method: "POST" }, z.object({ temporaryPassword: z.string() })),
  setActive: ({ target, active }: { target: LoginTarget; active: boolean }) =>
    apiRequest({ url: urls(target).active, method: "PUT", data: { active } }, loginSchema),
};
