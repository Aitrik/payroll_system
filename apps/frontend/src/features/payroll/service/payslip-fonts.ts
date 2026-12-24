import type { jsPDF } from "jspdf";
import regularUrl from "../assets/Inter-Regular.ttf?url";
import semiBoldUrl from "../assets/Inter-SemiBold.ttf?url";

/** The app's own font, cut down to Latin letters and ₹. The fonts built into PDFs have no ₹. */
export const PDF_FONT = "Inter";

async function loadBase64(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error("The payslip font couldn't be loaded. Try again.");
  const bytes = new Uint8Array(await response.arrayBuffer());
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""));
}

export async function addPdfFonts(doc: jsPDF): Promise<void> {
  const [regular, semiBold] = await Promise.all([regularUrl, semiBoldUrl].map(loadBase64));
  doc.addFileToVFS("Inter-Regular.ttf", regular).addFont("Inter-Regular.ttf", PDF_FONT, "normal");
  doc.addFileToVFS("Inter-SemiBold.ttf", semiBold).addFont("Inter-SemiBold.ttf", PDF_FONT, "bold");
}
