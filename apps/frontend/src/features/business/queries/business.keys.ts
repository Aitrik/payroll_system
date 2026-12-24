export type ResourceName = "clients" | "projects" | "domains" | "vms";

export const businessKeys = {
  all: ["business"] as const,
  list: (resource: ResourceName) => ["business", resource] as const,
};
