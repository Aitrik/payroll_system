import { decryptField, encryptField } from "../common/crypto/field-crypto.js";

/** Identity numbers are encrypted before they reach the database. */
export const PRIVATE_FIELDS = ["panNumber", "pfNumber", "esiNumber"] as const;

const PREFIX = "enc1:";
const isSealed = (value: string) => value.startsWith(PREFIX);

export const seal = (value: string, key: Buffer) => (isSealed(value) ? value : PREFIX + encryptField(value, key));
export const unseal = (value: string, key: Buffer) => (isSealed(value) ? decryptField(value.slice(PREFIX.length), key) : value);

function mapPrivate<T extends object>(record: T, change: (value: string) => string): T {
  const copy = { ...record } as Record<string, unknown>;
  for (const field of PRIVATE_FIELDS) if (typeof copy[field] === "string" && copy[field]) copy[field] = change(copy[field]);
  return copy as T;
}

export const sealPrivate = <T extends object>(record: T, key: Buffer) => mapPrivate(record, (v) => seal(v, key));
export const unsealPrivate = <T extends object>(record: T, key: Buffer) => mapPrivate(record, (v) => unseal(v, key));
/** For lists, which only need to show that a number is there. */
export const maskPrivate = <T extends object>(record: T) => mapPrivate(record, (v) => "•".repeat(Math.max(4, v.length - 4)) + v.slice(-4));
