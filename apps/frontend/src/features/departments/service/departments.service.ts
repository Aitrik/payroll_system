import { departmentsApi } from "../api/departments.api";

export const departmentsService = {
  list: async () => (await departmentsApi.list()).data,
  save: async ({ id, name }: { id: string | null; name: string }) =>
    (await (id ? departmentsApi.rename(id, name) : departmentsApi.create(name))).data,
  remove: departmentsApi.remove,
};
