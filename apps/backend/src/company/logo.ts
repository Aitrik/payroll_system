import { z } from "zod";

const PREFIX = "data:image/png;base64,";
const MAX_LENGTH = 200_000;
const MAX_SIDE = 512;
const PNG_SIGNATURE = "89504e470d0a1a0a";

/** Looks at the file itself, not at what it claims to be. */
function isSmallPng(dataUrl: string): boolean {
  if (!dataUrl.startsWith(PREFIX)) return false;
  const base64 = dataUrl.slice(PREFIX.length);
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) return false;
  const file = Buffer.from(base64, "base64");
  if (file.length < 24 || file.toString("hex", 0, 8) !== PNG_SIGNATURE || file.toString("latin1", 12, 16) !== "IHDR") return false;
  return [file.readUInt32BE(16), file.readUInt32BE(20)].every((side) => side > 0 && side <= MAX_SIDE);
}

/** A company logo, already shrunk to a small PNG by the frontend. */
export const logoSchema = z
  .string()
  .max(MAX_LENGTH, "The logo is too large")
  .refine(isSmallPng, `The logo must be a PNG of at most ${MAX_SIDE} by ${MAX_SIDE} pixels`);
