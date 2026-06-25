import pino from "pino";
import type { Env } from "../../config/env.js";

export function createLogger(env: Env) {
  return pino({
    level: env.LOG_LEVEL,
  });
}

export type Logger = ReturnType<typeof createLogger>;

export let logger: Logger;

export function setLogger(instance: Logger): void {
  logger = instance;
}
