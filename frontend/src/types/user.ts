import type { BaseRecord } from "@refinedev/core";

export type User = {
  name?: string;
  email?: string;
  role?: string;
  status?: "Active" | "Inactive" | "Pending" | "Invited" | string;
  created_at?: string;
};

export type UserRecord = BaseRecord & User;
