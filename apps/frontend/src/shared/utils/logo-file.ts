/** Logos are kept small enough to store with the company and load with every session. */
const MAX_SIDE = 320;
const MAX_LENGTH = 140_000;
const MAX_FILE_MB = 10;

export const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"];

/** Shrinks a picture to a small PNG, as a data URL. Throws an error with a message people can read. */
export async function readLogo(file: File): Promise<string> {
  if (!LOGO_TYPES.includes(file.type)) throw new Error("Choose a PNG, JPG or WebP picture.");
  if (file.size > MAX_FILE_MB * 1024 * 1024) throw new Error(`Choose a picture under ${MAX_FILE_MB} MB.`);

  const picture = await createImageBitmap(file).catch(() => {
    throw new Error("This picture can't be opened. Try another one.");
  });
  try {
    // Photos stay large as PNG, so shrink until the file is small enough.
    for (let side = MAX_SIDE; side >= 64; side = Math.round(side * 0.8)) {
      const scale = Math.min(1, side / Math.max(picture.width, picture.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(picture.width * scale));
      canvas.height = Math.max(1, Math.round(picture.height * scale));
      const context = canvas.getContext("2d");
      if (!context) break;
      context.imageSmoothingQuality = "high";
      context.drawImage(picture, 0, 0, canvas.width, canvas.height);
      const logo = canvas.toDataURL("image/png");
      if (logo.length <= MAX_LENGTH) return logo;
    }
  } finally {
    picture.close();
  }
  throw new Error("This picture can't be used. Try another one.");
}
