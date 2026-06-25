import { config } from "dotenv";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
config({ path: resolve(rootDir, ".env") });
config({ path: resolve(rootDir, "apps/backend/.env") });

import { loadEnv } from "./config/env.js";
import { createPrismaClient } from "./common/database/prisma.js";
import { createLogger, setLogger, logger } from "./common/logger.js";
import { createApp } from "./app.js";

async function main() {
  const env = loadEnv();
  setLogger(createLogger(env));

  const db = createPrismaClient(env);
  const app = createApp(env, db);

  app.listen(env.PORT, () => {
    logger.info({ port: env.PORT }, "Payroll API listening");
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
