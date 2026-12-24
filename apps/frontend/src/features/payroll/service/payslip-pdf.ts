import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { formatAmount, formatDate } from "@/shared/utils/format";
import { formatPeriod } from "@/shared/utils/period";
import type { PayrollLine, PayslipRun } from "../schemas/payroll.schemas";
import { paidDaysText } from "./payroll.service";

const INK: [number, number, number] = [24, 24, 27];
const GREY: [number, number, number] = [103, 103, 111];
const RULE: [number, number, number] = [222, 222, 226];
const SHADE: [number, number, number] = [246, 246, 247];
const MARGIN = 16;
const LOGO_BOX = { top: 15, width: 40, height: 16 };

/** One A4 page per employee, in a single file. */
export function downloadPayslips(run: PayslipRun, lines: PayrollLine[], logo: string | null): void {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  lines.forEach((line, index) => {
    if (index > 0) doc.addPage();
    drawPayslip(doc, run, line, logo);
  });
  doc.save(lines.length === 1 ? `Payslip_${lines[0].employeeCode}_${run.period}.pdf` : `Payslips_${run.period}.pdf`);
}

function drawPayslip(doc: jsPDF, run: PayslipRun, line: PayrollLine, logo: string | null): void {
  const width = doc.internal.pageSize.getWidth();
  const right = width - MARGIN;
  const write = (text: string, x: number, y: number, size: number, bold = false, colour = INK, align: "left" | "right" = "left") => {
    doc.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size).setTextColor(...colour);
    doc.text(text, x, y, { align });
  };

  let nameLeft = MARGIN;
  if (logo) {
    const size = doc.getImageProperties(logo);
    const scale = Math.min(LOGO_BOX.width / size.width, LOGO_BOX.height / size.height);
    const [w, h] = [size.width * scale, size.height * scale];
    // The alias stores the picture once, however many payslips are in the file.
    doc.addImage(logo, "PNG", MARGIN, LOGO_BOX.top + (LOGO_BOX.height - h) / 2, w, h, "logo", "FAST");
    nameLeft += w + 4;
  }
  // Long names wrap, so they never run into the title on the right.
  const name: string[] = doc.setFont("helvetica", "bold").setFontSize(15).splitTextToSize(run.companyName ?? "", right - 45 - nameLeft);
  name.slice(0, 2).forEach((text, i) => write(text, nameLeft, 24 + i * 6, 15, true));
  write(run.status === "locked" ? "Payslip" : "Draft payslip", right, 24, 15, true, INK, "right");
  write(formatPeriod(run.period), right, 30.5, 10, false, GREY, "right");
  doc.setDrawColor(...RULE).setLineWidth(0.3).line(MARGIN, 37, right, 37);

  const details = [
    ["Employee", line.employeeName],
    ["Employee code", line.employeeCode],
    ["Financial year", run.financialYear],
    ["Designation", line.designation ?? "-"],
    ["Department", line.department ?? "-"],
    ["Generated on", formatDate(run.generatedAt)],
  ];
  if (line.paidDays !== null) details.push(["Paid days", paidDaysText(line)!], ["Unpaid leave", line.unpaidLeaveDays ? `${line.unpaidLeaveDays} days` : "None"]);
  const tablesTop = 50 + Math.ceil(details.length / 3) * 14;
  const column = (right - MARGIN) / 3;
  details.forEach(([label, value], i) => {
    const x = MARGIN + (i % 3) * column;
    const y = 46 + Math.floor(i / 3) * 14;
    write(label, x, y, 8, false, GREY);
    write(doc.setFont("helvetica", "bold").setFontSize(10).splitTextToSize(value, column - 4)[0], x, y + 5, 10, true);
  });

  const amounts = (type: "earning" | "deduction") =>
    line.salaryComponents.filter((c) => c.componentType === type).map((c) => [c.componentName, formatAmount(c.amountRupees)]);
  const earnings = line.salaryComponents.length > 0 ? amounts("earning") : [["Basic", formatAmount(line.basicSalaryRupees)]];
  const deductions = amounts("deduction");

  const half = (right - MARGIN - 6) / 2;
  const table = (title: string, rows: string[][], totalLabel: string, total: number, left: number): number => {
    autoTable(doc, {
      startY: tablesTop,
      theme: "plain",
      margin: { left, right: width - left - half },
      tableWidth: half,
      styles: { font: "helvetica", fontSize: 9.5, textColor: INK, cellPadding: 2.6, lineColor: RULE },
      columnStyles: { 1: { halign: "right" } },
      head: [[title, { content: "Amount (Rs.)", styles: { halign: "right" } }]],
      headStyles: { fontStyle: "bold", fontSize: 9, fillColor: SHADE },
      body: rows.length > 0 ? rows : [["None", formatAmount(0)]],
      bodyStyles: { lineWidth: { bottom: 0.1 } },
      foot: [[totalLabel, { content: formatAmount(total), styles: { halign: "right" } }]],
      footStyles: { fontStyle: "bold" },
    });
    return (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  };
  const end = Math.max(
    table("Earnings", earnings, "Gross pay", line.grossSalaryRupees, MARGIN),
    table("Deductions", deductions, "Total deductions", line.deductionsRupees, MARGIN + half + 6),
  );

  doc.setFillColor(...SHADE).roundedRect(MARGIN, end + 8, right - MARGIN, 18, 2, 2, "F");
  write("Net pay", MARGIN + 6, end + 19, 11, true);
  write(`Rs. ${formatAmount(line.netSalaryRupees)}`, right - 6, end + 19.4, 15, true, INK, "right");
  const note = run.status === "locked" ? "This payslip was generated by computer and needs no signature." : "Draft: this payroll isn't final and may still change.";
  write(note, MARGIN, 282, 8, false, GREY);
}
