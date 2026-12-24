import { z } from "zod";

const parsed = z
  .object({ VITE_API_URL: z.string().url().default("http://localhost:4000") })
  .safeParse(import.meta.env);

if (!parsed.success) {
  throw new Error("VITE_API_URL must be a full address, for example https://api.example.com");
}

export const env = { apiUrl: parsed.data.VITE_API_URL.replace(/\/$/, "") };
