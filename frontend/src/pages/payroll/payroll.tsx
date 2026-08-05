"use client";

import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { API_URL } from "@/providers/constants";
import {
  CalendarRange,
  Download,
  FileSpreadsheet,
  IndianRupee,
  Loader2,
  TrendingDown,
  TrendingUp,
  Users,
  Plus,
  PackageOpen,
  Trash2,
} from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { DataTablePagination } from "@/components/refine-ui/data-table/data-table-pagination";

/* ─── types ─────────────────────────────────────────────────────────────── */

type PayrollRunSummary = {
  id: string;
  financialYear: string;
  period: string;
  status: string;
  generatedAt: string | null;
  employeeCount: number;
  totalGrossRupees: number;
  totalDeductionsRupees: number;
  totalNetRupees: number;
};

type SalaryLineComponent = {
  id: string;
  componentId: string;
  componentName: string;
  componentCode: string;
  componentType: "earning" | "deduction";
  amountRupees: number;
};

type PayrollRunLine = {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  department: string | null;
  designation: string | null;
  basicSalaryRupees: number;
  grossSalaryRupees: number;
  deductionsRupees: number;
  netSalaryRupees: number;
  generatedAt: string | null;
  salaryComponents: SalaryLineComponent[];
};

type PayrollRunDetail = PayrollRunSummary & {
  companyName: string | null;
  lines: PayrollRunLine[];
};

/* ─── helpers ───────────────────────────────────────────────────────────── */

const fmt = (v: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(v);

// jsPDF's built-in fonts don't support ₹ (U+20B9) — use Rs. prefix inside PDFs
const fmtPDF = (v: number) =>
  "Rs. " +
  new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(v);

const fmtShort = (v: number) => {
  if (v >= 10_00_000) return `₹${(v / 10_00_000).toFixed(1)}Cr`;
  if (v >= 1_00_000) return `₹${(v / 1_00_000).toFixed(1)}L`;
  if (v >= 1_000) return `₹${(v / 1_000).toFixed(1)}K`;
  return fmt(v);
};

const fmtDT = (v: string | null) =>
  v
    ? new Date(v).toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "-";

const parsePeriod = (p: string) => {
  if (p.length !== 6) return p;
  const y = p.slice(0, 4);
  const m = Number(p.slice(4, 6));
  return `${new Date(Number(y), m - 1, 1).toLocaleString("en-IN", { month: "long" })} ${y}`;
};

function defaultFY() {
  const now = new Date();
  const y = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return `${y}-${y + 1}`;
}
function defaultPeriod() {
  const now = new Date();
  return `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}`;
}

async function apiFetch(path: string, opts?: RequestInit) {
  const res = await fetch(`${API_URL}${path}`, {
    ...opts,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(opts?.headers ?? {}) },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error?.message ?? "Request failed");
  return body;
}

/* ─── PDF generation ────────────────────────────────────────────────────── */

function buildPayslipPDF(run: PayrollRunDetail, line: PayrollRunLine): jsPDF {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth();   // 210
  const margin = 14;

  /* ── header band ─────────────────────────────────────── */
  doc.setFillColor(30, 41, 59);                 // slate-800
  doc.rect(0, 0, W, 42, "F");

  // company name
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.setFont("helvetica", "bold");
  doc.text(run.companyName ?? "Company", margin, 17);

  // tag line / address placeholder
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(148, 163, 184);
  doc.text("Human Resources Department", margin, 24);
  doc.text("Confidential - For Employee Use Only", margin, 29);

  // right: SALARY SLIP + period
  doc.setTextColor(99, 102, 241);              // indigo-500
  doc.setFontSize(15);
  doc.setFont("helvetica", "bold");
  doc.text("SALARY SLIP", W - margin, 17, { align: "right" });

  doc.setTextColor(203, 213, 225);
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.text(parsePeriod(run.period), W - margin, 24, { align: "right" });
  doc.text(`FY ${run.financialYear}`, W - margin, 30, { align: "right" });

  // indigo accent stripe
  doc.setFillColor(99, 102, 241);
  doc.rect(0, 42, W, 2, "F");

  /* ── employee detail grid ────────────────────────────── */
  let y = 54;
  const fields = [
    ["Employee Code", line.employeeCode],
    ["Employee Name", line.employeeName],
    ["Department", line.department ?? "-"],
    ["Designation", line.designation ?? "-"],
    ["Pay Period", parsePeriod(run.period)],
    ["Date of Payment", fmtDT(run.generatedAt)],
  ];

  const fw = (W - margin * 2) / 3;
  fields.forEach(([label, value], i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = margin + col * fw;
    const ry = y + row * 14;

    doc.setFontSize(7.5);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(100, 116, 139);
    doc.text(label.toUpperCase(), x, ry);

    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(15, 23, 42);
    doc.text(value, x, ry + 5);
  });

  y += Math.ceil(fields.length / 3) * 14 + 6;

  // divider
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.4);
  doc.line(margin, y, W - margin, y);
  y += 8;

  /* ── two-column: earnings | deductions ───────────────── */
  // Use real salary components if available; fall back to simplified view
  const earnings = line.salaryComponents.filter((c) => c.componentType === "earning");
  const deductions = line.salaryComponents.filter((c) => c.componentType === "deduction");

  const earningsRows: [string, string][] = earnings.length > 0
    ? earnings.map((c) => [c.componentName, fmtPDF(c.amountRupees)])
    : [
        ["Basic Salary", fmtPDF(line.basicSalaryRupees)],
        ["House Rent Allowance (HRA)", fmtPDF(0)],
        ["Special Allowance", fmtPDF(Math.max(0, line.grossSalaryRupees - line.basicSalaryRupees))],
        ["Medical Allowance", fmtPDF(0)],
        ["Transport Allowance", fmtPDF(0)],
      ];

  const deductionsRows: [string, string][] = deductions.length > 0
    ? deductions.map((c) => [c.componentName, fmtPDF(c.amountRupees)])
    : [
        ["Provident Fund (PF)", fmtPDF(0)],
        ["ESI", fmtPDF(0)],
        ["Professional Tax", fmtPDF(0)],
        ["Income Tax (TDS)", fmtPDF(0)],
        ["Other Deductions", fmtPDF(line.deductionsRupees)],
      ];

  // Each half = (usable width / 2) with a 4mm gap between columns
  const usable = W - margin * 2;
  const gap = 4;
  const halfW = (usable - gap) / 2;
  const labelW = halfW * 0.6;
  const amtW = halfW * 0.4;

  const tableOpts = {
    theme: "plain" as const,
    styles: { fontSize: 9, cellPadding: { top: 3, bottom: 3, left: 3, right: 3 } },
    alternateRowStyles: { fillColor: [248, 250, 252] as [number, number, number] },
    // fix column widths so amounts always align right regardless of text length
    columnStyles: {
      0: { cellWidth: labelW },
      1: { cellWidth: amtW, halign: "right" as const },
    },
  };

  // Helper: build a head/foot row with explicit per-cell halign so headStyles
  // cannot override the amount column's right-alignment.
  const earningsHead = [
    [
      { content: "EARNINGS",     styles: { halign: "left"  as const } },
      { content: "AMOUNT (Rs.)", styles: { halign: "right" as const } },
    ],
  ];
  const earningsFoot = [
    [
      { content: "Gross Earnings",                    styles: { halign: "left"  as const } },
      { content: fmtPDF(line.grossSalaryRupees),      styles: { halign: "right" as const } },
    ],
  ];
  const deductionsHead = [
    [
      { content: "DEDUCTIONS",   styles: { halign: "left"  as const } },
      { content: "AMOUNT (Rs.)", styles: { halign: "right" as const } },
    ],
  ];
  const deductionsFoot = [
    [
      { content: "Total Deductions",            styles: { halign: "left"  as const } },
      { content: fmtPDF(line.deductionsRupees), styles: { halign: "right" as const } },
    ],
  ];

  // EARNINGS — left half
  autoTable(doc, {
    ...tableOpts,
    startY: y,
    head: earningsHead,
    body: earningsRows,
    foot: earningsFoot,
    headStyles: { fillColor: [240, 253, 244], textColor: [21, 128, 61],  fontStyle: "bold", fontSize: 8.5 },
    footStyles: { fillColor: [220, 252, 231], textColor: [22, 101, 52],  fontStyle: "bold", fontSize: 9.5 },
    margin: { left: margin, right: margin + halfW + gap },
    tableWidth: halfW,
  });

  const earningsEndY = (doc as any).lastAutoTable.finalY;

  // DEDUCTIONS — right half, same startY
  autoTable(doc, {
    ...tableOpts,
    startY: y,
    head: deductionsHead,
    body: deductionsRows,
    foot: deductionsFoot,
    headStyles: { fillColor: [255, 241, 242], textColor: [190, 18, 60], fontStyle: "bold", fontSize: 8.5 },
    footStyles: { fillColor: [254, 226, 226], textColor: [185, 28, 28], fontStyle: "bold", fontSize: 9.5 },
    margin: { left: margin + halfW + gap, right: margin },
    tableWidth: halfW,
  });

  const deductionsEndY = (doc as any).lastAutoTable.finalY;
  y = Math.max(earningsEndY, deductionsEndY) + 6;

  /* ── net pay band ────────────────────────────────────── */
  // Single clean bar: label left, amount right — no split box
  const barH = 18;
  doc.setFillColor(30, 41, 59);
  doc.roundedRect(margin, y, W - margin * 2, barH, 3, 3, "F");

  // left: label stack
  doc.setFontSize(7.5);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(148, 163, 184);
  doc.text("NET TAKE-HOME PAY", margin + 6, y + 7);

  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(99, 102, 241);        // indigo accent
  doc.text("(Rs.)", margin + 6, y + 13);

  // right: formatted amount
  const netNum = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(line.netSalaryRupees);
  doc.setFontSize(17);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(255, 255, 255);
  doc.text(netNum, W - margin - 6, y + 13, { align: "right" });

  y += 34;

  /* ── summary boxes ───────────────────────────────────── */
  const boxes = [
    { label: "Working Days", value: "-" },
    { label: "Paid Days", value: "-" },
    { label: "LOP Days", value: "0" },
    { label: "PF Number", value: "-" },
  ];
  const bw = (W - margin * 2) / boxes.length;
  boxes.forEach((b, i) => {
    const bx = margin + i * bw;
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(bx, y, bw - 2, 14, 2, 2, "F");

    doc.setFontSize(7);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(100, 116, 139);
    doc.text(b.label.toUpperCase(), bx + bw / 2 - 1, y + 5, { align: "center" });

    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(30, 41, 59);
    doc.text(b.value, bx + bw / 2 - 1, y + 11, { align: "center" });
  });

  y += 20;

  /* ── signature block ─────────────────────────────────── */
  const sigW = 60;
  doc.setDrawColor(203, 213, 225);
  doc.line(margin, y + 12, margin + sigW, y + 12);
  doc.line(W - margin - sigW, y + 12, W - margin, y + 12);

  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(100, 116, 139);
  doc.text("Employee Signature", margin + sigW / 2, y + 16, { align: "center" });
  doc.text("Authorised Signatory", W - margin - sigW / 2, y + 16, { align: "center" });

  /* ── footer ──────────────────────────────────────────── */
  const pH = doc.internal.pageSize.getHeight();
  doc.setFillColor(30, 41, 59);
  doc.rect(0, pH - 12, W, 12, "F");

  doc.setFontSize(7.5);
  doc.setFont("helvetica", "italic");
  doc.setTextColor(148, 163, 184);
  doc.text(
    "This is a computer-generated payslip and does not require a physical signature.",
    W / 2, pH - 6, { align: "center" }
  );

  return doc;
}

function downloadPayslip(run: PayrollRunDetail, line: PayrollRunLine) {
  buildPayslipPDF(run, line).save(`Payslip_${line.employeeCode}_${run.period}.pdf`);
}

function downloadAllPayslips(run: PayrollRunDetail) {
  run.lines.forEach((line, i) => {
    // stagger slightly so browser doesn't block multiple downloads
    setTimeout(() => {
      buildPayslipPDF(run, line).save(`Payslip_${line.employeeCode}_${run.period}.pdf`);
    }, i * 400);
  });
}

/* ─── main component ────────────────────────────────────────────────────── */

const PayrollPage = () => {
  // ── data state ────────────────────────────────────────────────────────────
  const [runs, setRuns] = useState<PayrollRunSummary[]>([]);
  const [selectedRun, setSelectedRun] = useState<PayrollRunDetail | null>(null);
  const [isPending, startTransition] = useTransition();
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // ── filter bar state ──────────────────────────────────────────────────────
  const [filterFY, setFilterFY] = useState(defaultFY);
  const [filterPeriod, setFilterPeriod] = useState(defaultPeriod);
  const [filterError, setFilterError] = useState<string | null>(null);
  const [empCodeFilter, setEmpCodeFilter] = useState("");

  // ── generate dialog state ─────────────────────────────────────────────────
  const [genFY, setGenFY] = useState(defaultFY);
  const [genPeriod, setGenPeriod] = useState(defaultPeriod);
  const [isGenerating, setIsGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  // ── selection state ───────────────────────────────────────────────────────
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [selDownloading, setSelDownloading] = useState(false);

  // ── pagination state ──────────────────────────────────────────────────────
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // ── derived: filtered lines ───────────────────────────────────────────────
  const filteredLines = (selectedRun?.lines ?? []).filter((l) =>
    empCodeFilter.trim() === "" ||
    l.employeeCode.toLowerCase().includes(empCodeFilter.trim().toLowerCase()) ||
    l.employeeName.toLowerCase().includes(empCodeFilter.trim().toLowerCase()),
  );

  const allSelected =
    filteredLines.length > 0 && filteredLines.every((l) => selectedIds.has(l.id));
  const someSelected = filteredLines.some((l) => selectedIds.has(l.id));

  // ── derived: paginated lines ──────────────────────────────────────────────
  const pageCount = Math.max(1, Math.ceil(filteredLines.length / pageSize));
  const paginatedLines = filteredLines.slice((page - 1) * pageSize, page * pageSize);

  // ── data loaders ──────────────────────────────────────────────────────────
  const loadRuns = async (preferredRunId?: string) => {
    const payload = await apiFetch("/payroll/runs");
    const nextRuns = (payload.data ?? []) as PayrollRunSummary[];
    setRuns(nextRuns);
    const runToLoad = preferredRunId ?? nextRuns[0]?.id;
    if (runToLoad) {
      await loadRunDetail(runToLoad);
      const matched = nextRuns.find((r) => r.id === runToLoad);
      if (matched) { setFilterFY(matched.financialYear); setFilterPeriod(matched.period); }
    } else {
      setSelectedRun(null);
    }
  };

  const loadRunDetail = async (runId: string) => {
    setLoadingDetails(true);
    setSelectedIds(new Set());
    try {
      const payload = await apiFetch(`/payroll/runs/${runId}`);
      setSelectedRun((payload.data ?? null) as PayrollRunDetail | null);
    } finally {
      setLoadingDetails(false);
    }
  };

  useEffect(() => {
    startTransition(() => {
      loadRuns().catch((err) =>
        setError(err instanceof Error ? err.message : "Unable to load payroll runs"),
      );
    });
  }, []);

  // reset to page 1 when filter text or selected run changes
  useEffect(() => { setPage(1); }, [empCodeFilter, selectedRun?.id]);

  // ── filter bar: load by FY + period ──────────────────────────────────────
  const handleLoadByFilter = (e?: React.FormEvent) => {
    e?.preventDefault();
    setFilterError(null);
    const match = runs.find(
      (r) => r.financialYear === filterFY.trim() && r.period === filterPeriod.trim(),
    );
    if (!match) {
      setFilterError(`No payroll run found for FY ${filterFY}, period ${filterPeriod}.`);
      return;
    }
    setEmpCodeFilter("");
    loadRunDetail(match.id).catch((err) =>
      setFilterError(err instanceof Error ? err.message : "Unable to load run"),
    );
  };

  // ── delete run ────────────────────────────────────────────────────────────
  const [isDeleting, setIsDeleting] = useState(false);
  const handleDeleteRun = async () => {
    if (!selectedRun) return;
    if (!window.confirm(`Delete payroll run for ${parsePeriod(selectedRun.period)}? This cannot be undone.`)) return;
    setIsDeleting(true);
    try {
      await apiFetch(`/payroll/runs/${selectedRun.id}`, { method: "DELETE" });
      await loadRuns();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete run");
    } finally {
      setIsDeleting(false);
    }
  };

  // ── generate ──────────────────────────────────────────────────────────────
  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsGenerating(true);
    setGenError(null);
    try {
      const payload = await apiFetch("/payroll/runs", {
        method: "POST",
        body: JSON.stringify({ financialYear: genFY, period: genPeriod }),
      });
      const created = payload.data as PayrollRunDetail;
      await loadRuns(created.id);
      setDialogOpen(false);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : "Unable to generate payroll");
    } finally {
      setIsGenerating(false);
    }
  };

  // ── selection helpers ─────────────────────────────────────────────────────
  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        filteredLines.forEach((l) => next.delete(l.id));
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        filteredLines.forEach((l) => next.add(l.id));
        return next;
      });
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  // ── download selected ─────────────────────────────────────────────────────
  const handleDownloadSelected = () => {
    if (!selectedRun) return;
    const toDownload = filteredLines.filter((l) => selectedIds.has(l.id));
    if (toDownload.length === 0) return;
    setSelDownloading(true);
    toDownload.forEach((line, i) => {
      setTimeout(() => {
        buildPayslipPDF(selectedRun, line).save(`Payslip_${line.employeeCode}_${selectedRun.period}.pdf`);
        if (i === toDownload.length - 1) setTimeout(() => setSelDownloading(false), 400);
      }, i * 350);
    });
  };

  // ── stat cards ────────────────────────────────────────────────────────────
  const stats = [
    { label: "Period",      value: selectedRun ? parsePeriod(selectedRun.period) : "-",       icon: <CalendarRange className="h-5 w-5" />, bg: "#e8f5f0", iconBg: "#2dbe8a" },
    { label: "Employees",   value: selectedRun ? String(selectedRun.employeeCount) : "0",     icon: <Users         className="h-5 w-5" />, bg: "#eff6ff", iconBg: "#3b82f6" },
    { label: "Total Gross", value: selectedRun ? fmtShort(selectedRun.totalGrossRupees) : "₹0", icon: <TrendingUp  className="h-5 w-5" />, bg: "#fff8ec", iconBg: "#f59e0b" },
    { label: "Deductions",  value: selectedRun ? fmtShort(selectedRun.totalDeductionsRupees) : "₹0", icon: <TrendingDown className="h-5 w-5" />, bg: "#fdecea", iconBg: "#ef4444" },
    { label: "Net Pay",     value: selectedRun ? fmtShort(selectedRun.totalNetRupees) : "₹0",  icon: <IndianRupee  className="h-5 w-5" />, bg: "#f3f0ff", iconBg: "#7c3aed" },
  ];

  return (
    <div className="space-y-5">

      {/* ── page header ───────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Payroll</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Filter by financial year and period, then download individual or selected payslips.
          </p>
        </div>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button className="gap-2">
              <Plus className="h-4 w-4" />
              Generate Payroll
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <FileSpreadsheet className="h-5 w-5 text-primary" />
                Generate Payroll Run
              </DialogTitle>
            </DialogHeader>
            <p className="text-sm text-slate-500">
              Runs are stored by financial year and monthly period and cannot be regenerated once created.
            </p>
            {genError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {genError}
              </div>
            )}
            <form onSubmit={handleGenerate} className="space-y-4 pt-1">
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-slate-700">Financial year</label>
                <Input value={genFY} onChange={(e) => setGenFY(e.target.value)} placeholder="2026-2027" />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-slate-700">Period (YYYYMM)</label>
                <Input value={genPeriod} onChange={(e) => setGenPeriod(e.target.value)} placeholder="202608" />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={isGenerating} className="gap-2">
                  {isGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />}
                  {isGenerating ? "Generating…" : "Generate"}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
      )}

      {/* ── stat cards ────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-5">
        {stats.map((s) => (
          <div key={s.label} className="relative flex flex-col gap-1.5 rounded-2xl p-5 shadow-sm" style={{ backgroundColor: s.bg }}>
            <div className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full text-white" style={{ backgroundColor: s.iconBg }}>
              {s.icon}
            </div>
            <p className="pr-10 text-xs font-semibold uppercase tracking-widest text-gray-500">{s.label}</p>
            <p className="text-xl font-bold text-gray-900">{s.value}</p>
          </div>
        ))}
      </div>

      {/* ── filter bar ────────────────────────────────────────────────────── */}
      <Card className="rounded-2xl border border-slate-200 shadow-sm">
        <form onSubmit={handleLoadByFilter} className="flex flex-wrap items-end gap-3 px-5 py-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Financial Year</label>
            <Input
              className="h-9 w-36 text-sm"
              value={filterFY}
              onChange={(e) => setFilterFY(e.target.value)}
              placeholder="2026-2027"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Period (YYYYMM)</label>
            <Input
              className="h-9 w-32 text-sm"
              value={filterPeriod}
              onChange={(e) => setFilterPeriod(e.target.value)}
              placeholder="202608"
            />
          </div>
          <Button type="submit" size="sm" className="h-9 gap-1.5" disabled={loadingDetails}>
            {loadingDetails ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
            Load Run
          </Button>

          {/* divider */}
          <div className="mx-1 hidden h-8 w-px bg-slate-200 xl:block" />

          {/* emp code / name search */}
          <div className="space-y-1">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Employee Code / Name</label>
            <div className="relative">
              <Input
                className="h-9 w-52 pl-8 text-sm"
                value={empCodeFilter}
                onChange={(e) => { setEmpCodeFilter(e.target.value); setSelectedIds(new Set()); }}
                placeholder="Search EMP001 or name…"
              />
              <svg className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0z" />
              </svg>
            </div>
          </div>

          {/* available runs hint */}
          {runs.length > 0 && (
            <p className="ml-auto self-end text-xs text-slate-400">
              {runs.length} run{runs.length !== 1 ? "s" : ""} available
              {selectedRun && ` · Showing ${parsePeriod(selectedRun.period)}`}
            </p>
          )}
        </form>
        {filterError && (
          <div className="border-t border-rose-100 bg-rose-50 px-5 py-2 text-xs text-rose-700">{filterError}</div>
        )}
      </Card>

      {/* ── run detail table ──────────────────────────────────────────────── */}
      <Card className="overflow-hidden rounded-2xl border border-slate-200 shadow-sm">

        {/* card header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {selectedRun ? `Payroll — ${parsePeriod(selectedRun.period)}` : "Payroll details"}
            </h2>
            {selectedRun && (
              <p className="mt-0.5 text-xs text-slate-400">
                {filteredLines.length} of {selectedRun.employeeCount} employee{selectedRun.employeeCount !== 1 ? "s" : ""}
                {empCodeFilter && " (filtered)"}
                &nbsp;·&nbsp;Generated {fmtDT(selectedRun.generatedAt)}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            {selectedRun && (
              <Badge className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-emerald-700">
                {selectedRun.status}
              </Badge>
            )}
            {selectedRun && selectedRun.status !== "approved" && (
              <Button
                size="sm"
                variant="ghost"
                className="h-8 gap-1.5 text-xs text-rose-500 hover:bg-rose-50 hover:text-rose-700"
                onClick={handleDeleteRun}
                disabled={isDeleting}
                title="Delete this payroll run"
              >
                {isDeleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                Delete run
              </Button>
            )}
            {someSelected && (
              <Button
                size="sm"
                className="h-8 gap-1.5 text-xs"
                onClick={handleDownloadSelected}
                disabled={selDownloading}
              >
                {selDownloading
                  ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  : <Download className="h-3.5 w-3.5" />}
                Download selected ({Array.from(selectedIds).filter((id) => filteredLines.some((l) => l.id === id)).length})
              </Button>
            )}
          </div>
        </div>

        <CardContent className="p-0">
          {loadingDetails ? (
            <div className="flex items-center justify-center gap-2 py-20 text-sm text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading payroll details…
            </div>
          ) : isPending && runs.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-20 text-sm text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading…
            </div>
          ) : !selectedRun ? (
            <div className="flex flex-col items-center gap-3 py-24 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
                <PackageOpen className="h-7 w-7 text-slate-400" />
              </div>
              <p className="text-sm text-slate-500">No payroll run found.</p>
              <p className="text-xs text-slate-400">Enter a financial year and period above, or generate a new run.</p>
            </div>
          ) : filteredLines.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-16 text-center">
              <p className="text-sm text-slate-500">No employees match "{empCodeFilter}".</p>
              <button className="text-xs text-primary underline" onClick={() => setEmpCodeFilter("")}>Clear filter</button>
            </div>
          ) : (
            <>
              <div className="w-full overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-50 hover:bg-slate-50">
                      {/* select-all checkbox */}
                      <TableHead className="w-10 pl-5">
                        <Checkbox
                          checked={allSelected}
                          onCheckedChange={toggleSelectAll}
                          aria-label="Select all"
                          className="h-5 w-5 border-slate-400 data-[state=checked]:border-primary"
                        />
                      </TableHead>
                      <TableHead className="w-[110px] text-xs font-semibold uppercase tracking-wider text-slate-500">Emp Code</TableHead>
                      <TableHead className="min-w-[170px] text-xs font-semibold uppercase tracking-wider text-slate-500">Employee</TableHead>
                      <TableHead className="min-w-[120px] text-xs font-semibold uppercase tracking-wider text-slate-500">Department</TableHead>
                      <TableHead className="min-w-[120px] text-right text-xs font-semibold uppercase tracking-wider text-slate-500">Basic</TableHead>
                      <TableHead className="min-w-[125px] text-right text-xs font-semibold uppercase tracking-wider text-slate-500">Gross</TableHead>
                      <TableHead className="min-w-[125px] text-right text-xs font-semibold uppercase tracking-wider text-slate-500">Deductions</TableHead>
                      <TableHead className="min-w-[125px] text-right text-xs font-semibold uppercase tracking-wider text-slate-500">Net Pay</TableHead>
                      <TableHead className="w-12 pr-5 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">PDF</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedLines.map((line) => {
                      const checked = selectedIds.has(line.id);
                      return (
                        <TableRow
                          key={line.id}
                          data-state={checked ? "selected" : undefined}
                          className={`cursor-pointer transition-colors ${checked ? "bg-indigo-50/60 hover:bg-indigo-50" : "hover:bg-slate-50/70"}`}
                          onClick={() => toggleSelect(line.id)}
                        >
                          <TableCell className="pl-5" onClick={(e) => e.stopPropagation()}>
                            <Checkbox
                              checked={checked}
                              onCheckedChange={() => toggleSelect(line.id)}
                              aria-label={`Select ${line.employeeName}`}
                              className="h-5 w-5 border-slate-400 data-[state=checked]:border-primary"
                            />
                          </TableCell>
                          <TableCell>
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
                              {line.employeeCode}
                            </span>
                          </TableCell>
                          <TableCell>
                            <div className="space-y-0.5">
                              <div className="text-sm font-semibold text-slate-900">{line.employeeName}</div>
                              <div className="text-xs text-slate-400">{line.designation ?? "-"}</div>
                            </div>
                          </TableCell>
                          <TableCell className="text-sm text-slate-600">{line.department ?? "-"}</TableCell>
                          <TableCell className="text-right text-sm tabular-nums text-slate-600">{fmt(line.basicSalaryRupees)}</TableCell>
                          <TableCell className="text-right text-sm tabular-nums font-medium text-emerald-700">{fmt(line.grossSalaryRupees)}</TableCell>
                          <TableCell className="text-right text-sm tabular-nums text-rose-600">{fmt(line.deductionsRupees)}</TableCell>
                          <TableCell className="text-right text-sm tabular-nums font-bold text-slate-900">{fmt(line.netSalaryRupees)}</TableCell>
                          <TableCell className="pr-5 text-right" onClick={(e) => e.stopPropagation()}>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 w-8 rounded-lg p-0 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600"
                              onClick={() => {
                                setDownloadingId(line.id);
                                buildPayslipPDF(selectedRun, line).save(`Payslip_${line.employeeCode}_${selectedRun.period}.pdf`);
                                setTimeout(() => setDownloadingId(null), 800);
                              }}
                              disabled={downloadingId === line.id}
                              title="Download payslip PDF"
                            >
                              {downloadingId === line.id
                                ? <Loader2 className="h-4 w-4 animate-spin" />
                                : <Download className="h-4 w-4" />}
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              {/* pagination */}
              <div className="border-t border-slate-100 bg-slate-50 px-5 py-3">
                <DataTablePagination
                  currentPage={page}
                  pageCount={pageCount}
                  setCurrentPage={setPage}
                  pageSize={pageSize}
                  setPageSize={(s) => { setPageSize(s); setPage(1); }}
                  total={filteredLines.length}
                />
              </div>

              {/* totals footer */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 bg-slate-50 px-6 py-4">
                <div className="flex items-center gap-3 text-sm text-slate-600">
                  <span className="font-semibold">
                    {filteredLines.length} employee{filteredLines.length !== 1 ? "s" : ""}
                    {empCodeFilter && " (filtered)"}
                  </span>
                  {someSelected && (
                    <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-semibold text-indigo-700">
                      {Array.from(selectedIds).filter((id) => filteredLines.some((l) => l.id === id)).length} selected
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-6 text-right">
                  <div>
                    <p className="text-xs text-slate-400">Gross</p>
                    <p className="tabular-nums text-sm font-semibold text-emerald-700">{fmt(selectedRun.totalGrossRupees)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">Deductions</p>
                    <p className="tabular-nums text-sm font-semibold text-rose-600">{fmt(selectedRun.totalDeductionsRupees)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">Net Pay</p>
                    <p className="tabular-nums text-base font-bold text-slate-900">{fmt(selectedRun.totalNetRupees)}</p>
                  </div>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default PayrollPage;
