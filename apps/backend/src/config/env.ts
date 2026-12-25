import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().default(4000),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().default("redis://localhost:6379"),
  CORS_ORIGIN: z.string().default("http://localhost:5173"),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  JWT_ACCESS_TTL: z.string().default("15m"),
  JWT_REFRESH_TTL: z.string().default("7d"),
  FIELD_ENCRYPTION_KEY: z.string().min(1),
  COOKIE_ACCESS_NAME: z.string().default("payroll_access"),
  COOKIE_REFRESH_NAME: z.string().default("payroll_refresh"),
  AUTH_RATE_LIMIT_WINDOW_MS: z.coerce.number().default(900_000),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().default(20),
  /** How many proxies stand in front of the server, such as 1 on most hosts. Their word is taken for a visitor's address. */
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  /** Requests a minute. */
  RATE_LIMIT_PER_ADDRESS: z.coerce.number().int().positive().default(600),
  RATE_LIMIT_PER_PERSON: z.coerce.number().int().positive().default(300),
  /** An hour, from one address. */
  RATE_LIMIT_NEW_COMPANIES: z.coerce.number().int().positive().default(10),
  AUTH_LOCKOUT_THRESHOLD: z.coerce.number().default(5),
  AUTH_LOCKOUT_DURATION_MS: z.coerce.number().default(900_000),
  LOG_LEVEL: z.string().default("info"),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GOOGLE_CALLBACK_URL: z.string().default("http://localhost:4000/auth/google/callback"),
  FRONTEND_URL: z.string().default("http://localhost:5173"),
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(): Env {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const formatted = parsed.error.flatten().fieldErrors;
    throw new Error(`Invalid environment configuration: ${JSON.stringify(formatted)}`);
  }
  return parsed.data;
}

export function getFieldEncryptionKeyBuffer(env: Env): Buffer {
  const key = Buffer.from(env.FIELD_ENCRYPTION_KEY, "base64");
  if (key.length !== 32) {
    throw new Error("FIELD_ENCRYPTION_KEY must decode to exactly 32 bytes (base64)");
  }
  return key;
}
