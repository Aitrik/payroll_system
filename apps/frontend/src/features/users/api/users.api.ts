import { apiRequest, ENDPOINTS, pageOf, type PageQuery } from "@/shared/api";
import { portalUserSchema } from "../schemas/user.schemas";

export interface UserQuery extends PageQuery {
  name?: string;
  role?: string;
}

export const usersApi = {
  list: (query: UserQuery) => apiRequest({ url: ENDPOINTS.users.list, params: query }, pageOf(portalUserSchema)),
  create: (body: object) => apiRequest({ url: ENDPOINTS.users.list, method: "POST", data: body }, portalUserSchema),
};
