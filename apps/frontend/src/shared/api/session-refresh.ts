import axios from "axios";
import { env } from "@/config/env";

const LAST_REFRESH_KEY = "payroll-last-refresh";
let inFlight: Promise<void> | null = null;

/**
 * Renews the session cookie. Requests that fail together share one renewal, and so do
 * browser tabs: each renewal cancels the previous token, so a second one would sign the user out.
 */
export function refreshSession(requestStartedAt: number): Promise<void> {
  inFlight ??= withLock(async () => {
    if (Number(localStorage.getItem(LAST_REFRESH_KEY) ?? 0) > requestStartedAt) return;
    await axios.post(`${env.apiUrl}/auth/refresh`, null, { withCredentials: true, timeout: 15_000 });
    localStorage.setItem(LAST_REFRESH_KEY, String(Date.now()));
  }).finally(() => {
    inFlight = null;
  });
  return inFlight;
}

async function withLock(task: () => Promise<void>): Promise<void> {
  // Locks are missing on plain http sites other than localhost.
  if (!navigator.locks) return task();
  await navigator.locks.request("payroll-session-refresh", task);
}
