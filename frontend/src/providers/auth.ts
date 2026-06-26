import type { AuthProvider } from "@refinedev/core";
import { API_URL } from "./constants";

export const authProvider: AuthProvider = {
  login: async ({ email, password, totpCode, providerName }) => {
    if (providerName === "google") {
      window.location.href = `${API_URL}/auth/google`;
      return { success: true };
    }

    try {
      const res = await fetch(`${API_URL}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email, password, ...(totpCode ? { totpCode } : {}) }),
      });

      const data = await res.json();

      if (res.ok) {
        return { success: true, redirectTo: "/" };
      }

      return {
        success: false,
        error: { name: "LoginError", message: data?.error?.message ?? "Invalid email or password" },
      };
    } catch {
      return { success: false, error: { name: "NetworkError", message: "Cannot reach server" } };
    }
  },

  logout: async () => {
    await fetch(`${API_URL}/auth/logout`, {
      method: "POST",
      credentials: "include",
    }).catch(() => {});
    return { success: true, redirectTo: "/login" };
  },

  check: async () => {
    try {
      const res = await fetch(`${API_URL}/auth/me`, { credentials: "include" });
      if (res.ok) return { authenticated: true };
    } catch {}
    return { authenticated: false, redirectTo: "/login" };
  },

  getIdentity: async () => {
    try {
      const res = await fetch(`${API_URL}/auth/me`, { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        return {
          ...data.user,
          name: `${data.user.firstName} ${data.user.lastName}`,
          role: data.user.role,
        };
      }
    } catch {}
    return null;
  },

  onError: async (error) => {
    if (error?.status === 401) return { logout: true };
    return { error };
  },

  register: async ({ email, password, companyName, firstName, lastName }) => {
    try {
      const res = await fetch(`${API_URL}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          companyName,
          adminEmail: email,
          adminPassword: password,
          adminFirstName: firstName,
          adminLastName: lastName,
        }),
      });

      const data = await res.json();

      if (res.ok) {
        return { success: true, redirectTo: "/login" };
      }

      return {
        success: false,
        error: { name: "RegisterError", message: data?.error?.message ?? "Registration failed" },
      };
    } catch {
      return { success: false, error: { name: "NetworkError", message: "Cannot reach server" } };
    }
  },
};
