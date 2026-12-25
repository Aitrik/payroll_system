import { z } from "zod";
import { apiCommand, apiRequest, ENDPOINTS, listOf } from "@/shared/api";
import { roleSchema, type RoleForm } from "../schemas/role.schemas";

const one = z.object({ data: roleSchema });

export const rolesApi = {
  list: async () => (await apiRequest({ url: ENDPOINTS.roles.list }, listOf(roleSchema))).data,
  /** Adds a role when there is no ID. */
  save: async ({ id, values: data }: { id: string | null; values: RoleForm }) =>
    (await apiRequest(id ? { url: ENDPOINTS.roles.detail(id), method: "PUT", data } : { url: ENDPOINTS.roles.list, method: "POST", data }, one)).data,
  remove: ({ id }: { id: string; name: string }) => apiCommand({ url: ENDPOINTS.roles.detail(id), method: "DELETE" }),
  give: ({ userId, roleId }: { userId: string; roleId: string; name: string }) =>
    apiCommand({ url: ENDPOINTS.users.role(userId), method: "PUT", data: { roleId } }),
};
