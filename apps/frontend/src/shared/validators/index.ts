import { z } from "zod";

/** A number typed as text. Empty becomes null. */
export const optionalNumber = z
  .string()
  .trim()
  .regex(/^(\d+(\.\d{1,2})?)?$/, "Enter a number, with up to 2 decimals")
  .transform((v) => (v === "" ? null : Number(v)));

/** Text that may be empty, but must fit the pattern when filled in. Saved in capitals. */
export const optionalCode = (pattern: RegExp, message: string) =>
  z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => v === "" || pattern.test(v), message);

export const requiredText = (message: string) => z.string().trim().min(1, message);
export const isoDate = (message: string) => z.string().regex(/^\d{4}-\d{2}-\d{2}$/, message);
