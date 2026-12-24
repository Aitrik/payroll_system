import { fetchAllPages } from "@/shared/api";
import { usersApi, type UserQuery } from "../api/users.api";
import type { NewUserForm } from "../schemas/user.schemas";

export const usersService = {
  list: usersApi.list,
  /** Everyone matching the filters, in the same order. */
  listMatching: (query: Omit<UserQuery, "page" | "pageSize">) => fetchAllPages((page) => usersApi.list({ ...query, ...page })),
  create: (values: NewUserForm) => usersApi.create({ ...values, status: "active" }),
};
