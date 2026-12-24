import axios, { type AxiosRequestConfig, type InternalAxiosRequestConfig } from "axios";
import type { ZodTypeAny, z } from "zod";
import { env } from "@/config/env";
import { ApiError, toApiError } from "./api-error";
import { refreshSession } from "./session-refresh";

type TrackedConfig = InternalAxiosRequestConfig & { startedAt?: number; retried?: boolean };

/** The session lives in httpOnly cookies, so no token is ever visible to JavaScript. */
const httpClient = axios.create({ baseURL: env.apiUrl, withCredentials: true, timeout: 30_000 });

/** For these, "401" is the answer rather than a sign that the session ran out. */
const NO_REFRESH = ["/auth/login", "/auth/register", "/auth/logout"];

let onSessionExpired: () => void = () => {};
export function setOnSessionExpired(handler: () => void): void {
  onSessionExpired = handler;
}

httpClient.interceptors.request.use((config: TrackedConfig) => {
  config.startedAt = Date.now();
  return config;
});

httpClient.interceptors.response.use(undefined, async (error) => {
  const config = error.config as TrackedConfig | undefined;
  const canRefresh =
    error.response?.status === 401 && config && !config.retried && !NO_REFRESH.includes(config.url ?? "");

  if (canRefresh) {
    try {
      await refreshSession(config.startedAt ?? Date.now());
    } catch (refreshError) {
      const reason = toApiError(refreshError);
      // Being offline is not the same as being signed out.
      if (reason.status === 401) onSessionExpired();
      throw reason.status === 401 ? toApiError(error) : reason;
    }
    config.retried = true;
    return httpClient(config);
  }
  throw toApiError(error);
});

/** Sends a request and checks that the answer has the expected shape. */
export async function apiRequest<S extends ZodTypeAny>(config: AxiosRequestConfig, schema: S): Promise<z.output<S>> {
  const { data } = await httpClient.request(config);
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    // Field names only: responses contain salaries.
    console.error(`Unexpected response from ${config.url}:`, parsed.error.issues.map((i) => i.path.join(".")));
    throw new ApiError(0, "BAD_RESPONSE", "The server sent an unexpected answer. Please try again.");
  }
  return parsed.data;
}

export async function apiCommand(config: AxiosRequestConfig): Promise<void> {
  await httpClient.request(config);
}
