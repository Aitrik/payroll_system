import type { DataProvider } from "@refinedev/core";
import { API_URL } from "./constants";

const apiFetch = (path: string, options?: RequestInit) =>
  fetch(`${API_URL}${path}`, { ...options, credentials: "include" });

export const dataProvider: DataProvider = {
  getList: async ({ resource, pagination, filters, sorters }) => {
    const page = (pagination as any)?.current ?? pagination?.currentPage ?? 1;
    const pageSize = pagination?.pageSize ?? 20;
    const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });

    if (sorters?.[0]) {
      params.set("sortField", sorters[0].field);
      params.set("sortOrder", sorters[0].order);
    }

    filters?.forEach((f) => {
      if ("field" in f) params.set(f.field, String(f.value));
    });

    const res = await apiFetch(`/${resource}?${params}`);
    if (!res.ok) throw await res.json();
    const data = await res.json();

    return {
      data: data.data ?? data,
      total: data.total ?? data.length ?? 0,
    };
  },

  getOne: async ({ resource, id }) => {
    const res = await apiFetch(`/${resource}/${id}`);
    if (!res.ok) throw await res.json();
    const data = await res.json();
    return { data };
  },

  create: async ({ resource, variables }) => {
    const res = await apiFetch(`/${resource}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(variables),
    });
    if (!res.ok) throw await res.json();
    const data = await res.json();
    return { data };
  },

  update: async ({ resource, id, variables }) => {
    const res = await apiFetch(`/${resource}/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(variables),
    });
    if (!res.ok) throw await res.json();
    const data = await res.json();
    return { data };
  },

  deleteOne: async ({ resource, id }) => {
    const res = await apiFetch(`/${resource}/${id}`, { method: "DELETE" });
    if (!res.ok) throw await res.json();
    const data = await res.json();
    return { data };
  },

  getApiUrl: () => API_URL,
};
