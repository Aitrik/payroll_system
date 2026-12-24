import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { amountInWords } from "@/shared/utils/amount-in-words";
import { formatAmount, formatDate } from "@/shared/utils/format";
import { formatPeriod } from "@/shared/utils/period";
import type { PayrollLine, PayslipRun } from "../schemas/payroll.schemas";
import { paidDaysText } from "./payroll.service";
import { addPdfFonts, PDF_FONT } from "./payslip-fonts";

type Colour = [number, number, number];
const INK: Colour = [20, 20, 20];
const HEAD: Colour = [205, 205, 205];
const WATERMARK: Colour = [240, 240, 240];

/** Millimetres on an A4 page. */
const MARGIN = 16;
const CENTRE = 105;
const RIGHT = 210 - MARGIN;
const WIDTH = RIGHT - MARGIN;
const BOTTOM = 297 - MARGIN;
const LOGO_BOX = { top: 14, width: 60, height: 18 };
const AMOUNT_WIDTH = 34;
const NAME_WIDTH = WIDTH / 2 - AMOUNT_WIDTH;
/** The net pay in words, the signatures and the note, which stay together. */
const ENDING_HEIGHT = 66;

interface CompanyDetails {
  logo: string | null;
  /** Up to 4 lines. */
  address: string | null;
}

/** One A4 page per employee, in a single file. */
export async function downloadPayslips(run: PayslipRun, lines: PayrollLine[], company: CompanyDetails): Promise<void> {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  await addPdfFonts(doc);
  doc.setProperties({ title: `Payslip for ${formatPeriod(run.period)}`, author: run.companyName ?? "" });
  lines.forEach((line, index) => {
    if (index > 0) doc.addPage();
    drawPayslip(doc, run, line, company);
  });
  doc.save(lines.length === 1 ? `Payslip_${lines[0].employeeCode}_${run.period}.pdf` : `Payslips_${run.period}.pdf`);
}

interface TextStyle {
  size: number;
  bold?: boolean;
  colour?: Colour;
  align?: "left" | "right" | "center";
  angle?: number;
}

function setFont(doc: jsPDF, { size, bold = false, colour = INK }: TextStyle): void {
  doc.setFont(PDF_FONT, bold ? "bold" : "normal").setFontSize(size).setTextColor(...colour);
}

function write(doc: jsPDF, text: string, x: number, y: number, style: TextStyle): void {
  setFont(doc, style);
  doc.text(text, x, y, { align: style.align, angle: style.angle });
}

/** The text on at most `max` lines. What doesn't fit ends in "…". */
function wrap(doc: jsPDF, text: string, width: number, style: TextStyle, max = 1): string[] {
  setFont(doc, style);
  const lines: string[] = doc.splitTextToSize(text, width);
  if (lines.length <= max) return lines;
  let last = lines[max - 1];
  while (last && doc.getTextWidth(`${last}…`) > width) last = last.slice(0, -1);
  return [...lines.slice(0, max - 1), `${last.trimEnd()}…`];
}

function drawPayslip(doc: jsPDF, run: PayslipRun, line: PayrollLine, company: CompanyDetails): void {
  const draft = run.status !== "locked";
  if (draft) write(doc, "DRAFT", 62, 205, { size: 120, bold: true, colour: WATERMARK, angle: 45 });
  let y = drawHeading(doc, run, company, draft);
  y = drawDetails(doc, run, line, y + 13);
  y = drawAmounts(doc, line, y + 6);
  if (y + ENDING_HEIGHT > BOTTOM) {
    doc.addPage();
    y = MARGIN;
  }
  drawEnding(doc, line, draft, y);
}

/** Logo, title, company name and address in the middle. Returns where it ends. */
function drawHeading(doc: jsPDF, run: PayslipRun, { logo, address }: CompanyDetails, draft: boolean): number {
  let y = 22;
  if (logo) {
    const size = doc.getImageProperties(logo);
    const scale = Math.min(LOGO_BOX.width / size.width, LOGO_BOX.height / size.height);
    const [w, h] = [size.width * scale, size.height * scale];
    // The alias stores the picture once, however many payslips are in the file.
    doc.addImage(logo, "PNG", CENTRE - w / 2, LOGO_BOX.top, w, h, "logo", "FAST");
    y = LOGO_BOX.top + h + 9;
  }
  write(doc, draft ? "Draft Payslip" : "Payslip", CENTRE, y, { size: 15, bold: true, align: "center" });
  const name = wrap(doc, run.companyName ?? "", WIDTH, { size: 11 }, 2);
  name.forEach((text, i) => write(doc, text, CENTRE, y + 7 + i * 5, { size: 11, align: "center" }));
  y += 7 + (name.length - 1) * 5;
  if (!address) return y;
  const lines = wrap(doc, address, WIDTH - 30, { size: 10 }, 6);
  lines.forEach((text, i) => write(doc, text, CENTRE, y + 5.6 + i * 4.6, { size: 10, align: "center" }));
  return y + 5.6 + (lines.length - 1) * 4.6;
}

/** Who and what the payslip is for, in two columns, leaving out what isn't known. Returns where it ends. */
function drawDetails(doc: jsPDF, run: PayslipRun, line: PayrollLine, top: number): number {
  const { employee } = line;
  const columns = [
    [
      ["Employee Code", line.employeeCode],
      ["Date of Joining", employee && formatDate(employee.dateOfJoining)],
      ["Pay Period", formatPeriod(run.period)],
      ["Worked Days", paidDaysText(line)],
      ["Unpaid Leave", line.unpaidLeaveDays ? `${line.unpaidLeaveDays} ${line.unpaidLeaveDays === 1 ? "day" : "days"}` : null],
      ["Bank", employee?.bankName],
    ],
    [
      ["Employee Name", line.employeeName],
      ["Designation", line.designation],
      ["Department", line.department],
      ["PAN", employee?.panNumber],
      ["PF Number", employee?.pfNumber],
      ["ESI Number", employee?.esiNumber],
    ],
  ];
  const style = { size: 10 };
  const ends = columns.map((rows, column) => {
    const x = MARGIN + column * (WIDTH / 2 + 2);
    let y = top;
    for (const [label, value] of rows) {
      if (!value) continue;
      write(doc, label!, x, y, style);
      write(doc, ":", x + 32, y, style);
      const lines = wrap(doc, value, WIDTH / 2 - 38, style, 2);
      lines.forEach((text, i) => write(doc, text, x + 35, y + i * 4.6, style));
      y += 6.2 + (lines.length - 1) * 4.6;
    }
    return y;
  });
  return Math.max(...ends);
}

/** Earnings and deductions side by side in one table, with the totals and net pay below. Returns where it ends. */
function drawAmounts(doc: jsPDF, line: PayrollLine, top: number): number {
  const amounts = (type: "earning" | "deduction") =>
    line.salaryComponents.filter((c) => c.componentType === type).map((c) => [c.componentName, formatAmount(c.amountRupees)]);
  // Older payslips without a salary have no components.
  const earnings = line.salaryComponents.length > 0 ? amounts("earning") : [["Basic", formatAmount(line.basicSalaryRupees)]];
  const deductions = amounts("deduction");
  const rows = Array.from({ length: Math.max(earnings.length, deductions.length) }, (_, i) => [
    ...(earnings[i] ?? ["", ""]),
    ...(deductions[i] ?? ["", ""]),
  ]);

  const total = (content: string) => ({ content, styles: { halign: "right" as const } });
  const net = (content: string) => ({ content, styles: { halign: "right" as const, fontStyle: "bold" as const } });
  autoTable(doc, {
    startY: top,
    theme: "plain",
    margin: { left: MARGIN, right: MARGIN, top: MARGIN, bottom: MARGIN },
    styles: { font: PDF_FONT, fontSize: 10, textColor: INK, cellPadding: { vertical: 1.3, horizontal: 2 }, lineColor: INK },
    columnStyles: {
      0: { cellWidth: NAME_WIDTH },
      1: { cellWidth: AMOUNT_WIDTH, halign: "right" },
      2: { cellWidth: NAME_WIDTH },
      3: { cellWidth: AMOUNT_WIDTH, halign: "right" },
    },
    head: [["Earnings", "Amount (₹)", "Deductions", "Amount (₹)"]],
    headStyles: { fontStyle: "bold", halign: "center", fillColor: HEAD, lineWidth: 0.25, cellPadding: 1.8 },
    body: [
      ...rows,
      [{ content: "", colSpan: 4 }],
      [total("Total Earnings"), formatAmount(line.grossSalaryRupees), total("Total Deductions"), formatAmount(line.deductionsRupees)],
      ["", "", net("Net Pay"), net(formatAmount(line.netSalaryRupees))],
    ],
    // A frame and the lines between the columns, on each page the table covers.
    didDrawPage: ({ table, cursor }) => {
      const start = table.pageNumber === 1 ? top : MARGIN;
      const end = cursor?.y ?? start;
      doc.setDrawColor(...INK).setLineWidth(0.25).rect(MARGIN, start, WIDTH, end - start);
      for (const x of [NAME_WIDTH, WIDTH / 2, WIDTH / 2 + NAME_WIDTH]) doc.line(MARGIN + x, start, MARGIN + x, end);
    },
  });
  return (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
}

function drawEnding(doc: jsPDF, line: PayrollLine, draft: boolean, top: number): void {
  write(doc, `₹${formatAmount(line.netSalaryRupees)}`, CENTRE, top + 13, { size: 12, bold: true, align: "center" });
  const words = { size: 10, align: "center" as const };
  wrap(doc, amountInWords(line.netSalaryRupees), WIDTH, words, 2).forEach((text, i) => write(doc, text, CENTRE, top + 18.6 + i * 4.6, words));

  const signature = 60;
  doc.setDrawColor(...INK).setLineWidth(0.25);
  for (const [label, x] of [["Employer Signature", MARGIN], ["Employee Signature", RIGHT - signature]] as const) {
    write(doc, label, x + signature / 2, top + 33, { size: 10, align: "center" });
    doc.line(x, top + 51, x + signature, top + 51);
  }
  const note = draft ? "This payroll isn't final, so these amounts may still change." : "This is a system generated payslip.";
  write(doc, note, CENTRE, top + 63, { size: 9, align: "center" });
}
