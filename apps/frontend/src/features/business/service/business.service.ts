import { businessApi } from "../api/business.api";

/** Removes the `{ data }` wrapper and takes one argument, as mutations need. */
function resource<Row, Values>(api: {
  list: () => Promise<{ data: Row[] }>;
  save: (id: string | null, values: Values) => Promise<{ data?: Row }>;
  remove: (id: string) => Promise<void>;
}) {
  return {
    list: async () => (await api.list()).data,
    save: async ({ id, values }: { id: string | null; values: Values }) => (await api.save(id, values)).data as Row,
    remove: api.remove,
  };
}

export const businessService = {
  clients: resource(businessApi.clients),
  projects: resource(businessApi.projects),
  domains: resource(businessApi.domains),
  vms: resource(businessApi.vms),
};
