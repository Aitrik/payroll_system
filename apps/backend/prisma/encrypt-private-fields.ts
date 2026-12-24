/**
 * Encrypts PAN, PF and ESI numbers saved before encryption was added. Safe to run again.
 * Run from apps/backend: npx tsx prisma/encrypt-private-fields.ts
 */
import { PrismaClient } from "@prisma/client";
import { config } from "dotenv";
config();
import { getFieldEncryptionKeyBuffer, loadEnv } from "../src/config/env.js";
import { PRIVATE_FIELDS, seal, unseal } from "../src/employees/private-fields.js";

const db = new PrismaClient();
const key = getFieldEncryptionKeyBuffer(loadEnv());
const select = { id: true, panNumber: true, pfNumber: true, esiNumber: true } as const;

let changed = 0;
await db.$transaction(
  async (tx) => {
    for (const employee of await tx.employee.findMany({ select })) {
      const data: Partial<Record<(typeof PRIVATE_FIELDS)[number], string>> = {};
      for (const field of PRIVATE_FIELDS) {
        const value = employee[field];
        if (!value) continue;
        const sealed = seal(value, key);
        if (unseal(sealed, key) !== unseal(value, key)) throw new Error(`Employee ${employee.id}: ${field} didn't survive encryption`);
        if (sealed !== value) data[field] = sealed;
      }
      if (Object.keys(data).length === 0) continue;
      await tx.employee.update({ where: { id: employee.id }, data, select: { id: true } });
      changed++;
    }
  },
  { timeout: 60_000 },
);
console.log(`Encrypted the numbers of ${changed} employees.`);
await db.$disconnect();
