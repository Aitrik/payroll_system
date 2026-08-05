"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { API_URL } from "@/providers/constants";
import { Plus, Loader2, Layers, Users, ClipboardList, Pencil, Check } from "lucide-react";

/* ─── types ──────────────────────────────────────────────────────────────── */

type CalcType = "flat" | "pct_of_basic" | "pct_of_ctc" | "pct_of_gross" | "residual" | "statutory_pf";
type CompType = "earning" | "deduction";

type SalaryComponent = {
  id: string;
  name: string;
  code: string;
  type: CompType;
  calculationType: CalcType;
  defaultValue: number;
  displayOrder: number;
  isActive: boolean;
};

type StructureComponent = {
  id: string;
  salaryComponentId: string;
  valueOverride: number | null;
  displayOrder: number;
  component: SalaryComponent;
};

type SalaryStructure = {
  id: string;
  name: string;
  isDefault: boolean;
  isActive: boolean;
  employeeCount?: number;
  components: StructureComponent[];
};

type Assignment = {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  department: string | null;
  salaryStructureId: string;
  structureName: string;
  annualCtcRupees: number;
  effectiveFrom: string;
  effectiveTo: string | null;
};

/* ─── helpers ────────────────────────────────────────────────────────────── */

const CALC_LABELS: Record<CalcType, string> = {
  flat:          "Flat Amount (₹/month)",
  pct_of_basic:  "% of Basic",
  pct_of_ctc:    "% of CTC",
  pct_of_gross:  "% of Gross",
  residual:      "Residual",
  statutory_pf:  "Statutory PF",
};

const CALC_DESC: Partial<Record<CalcType, string>> = {
  residual:     "Residual = Monthly CTC − all other earnings. Typically used for Special Allowance.",
  statutory_pf: "PF is computed automatically: 12% of Basic salary, capped at ₹1,800/month.",
};

const fmt = (v: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(v);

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

/* ─── Component form ─────────────────────────────────────────────────────── */

function ComponentForm({
  initial,
  nextOrder,
  onSave,
  onClose,
}: {
  initial?: SalaryComponent;
  nextOrder: number;
  onSave: (comp: SalaryComponent) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [code, setCode] = useState(initial?.code ?? "");
  const [type, setType] = useState<CompType>(initial?.type ?? "earning");
  const [calcType, setCalcType] = useState<CalcType>(initial?.calculationType ?? "pct_of_ctc");
  const [defaultValue, setDefaultValue] = useState(String(initial?.defaultValue ?? ""));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isFlat = calcType === "flat";
  const isStatutory = calcType === "statutory_pf" || calcType === "residual";
  const desc = CALC_DESC[calcType];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const payload = {
        name,
        code: code.toUpperCase(),
        type,
        calculationType: calcType,
        defaultValue: isStatutory ? 0 : Number(defaultValue),
        displayOrder: initial?.displayOrder ?? nextOrder,
      };
      let result: SalaryComponent;
      if (initial) {
        const res = await apiFetch(`/salary-structure/components/${initial.id}`, { method: "PUT", body: JSON.stringify(payload) });
        result = res.data;
      } else {
        const res = await apiFetch("/salary-structure/components", { method: "POST", body: JSON.stringify(payload) });
        result = res.data;
      }
      onSave(result);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 pt-1">
      {error && <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-slate-700">Component Name</label>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Basic Salary" required />
        </div>
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-slate-700">Code</label>
          <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="BASIC" required disabled={!!initial} className={initial ? "bg-slate-50 text-slate-500" : ""} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-slate-700">Type</label>
          <Select value={type} onValueChange={(v) => setType(v as CompType)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="earning">Earning</SelectItem>
              <SelectItem value="deduction">Deduction</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-slate-700">Calculation Type</label>
          <Select value={calcType} onValueChange={(v) => setCalcType(v as CalcType)}>
            <SelectTrigger className="truncate"><SelectValue /></SelectTrigger>
            <SelectContent>
              {(Object.keys(CALC_LABELS) as CalcType[]).map((k) => (
                <SelectItem key={k} value={k}>{CALC_LABELS[k]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      {!isStatutory && (
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-slate-700">
            {isFlat ? "Default Amount (₹/month)" : "Default Value (%)"}
          </label>
          <Input
            type="number"
            min={0}
            step={isFlat ? 1 : 0.01}
            value={defaultValue}
            onChange={(e) => setDefaultValue(e.target.value)}
            placeholder={isFlat ? "1250" : "40"}
            required
          />
        </div>
      )}
      {desc && (
        <div className="rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-sm text-blue-700">{desc}</div>
      )}
      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
        <Button type="submit" disabled={loading} className="gap-2">
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          {initial ? "Update" : "Create"}
        </Button>
      </div>
    </form>
  );
}

/* ─── Structure form ─────────────────────────────────────────────────────── */

function StructureForm({
  allComponents,
  initial,
  onSave,
  onClose,
}: {
  allComponents: SalaryComponent[];
  initial?: SalaryStructure;
  onSave: (s: SalaryStructure) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [isDefault, setIsDefault] = useState(initial?.isDefault ?? false);
  const [rows, setRows] = useState<Array<{ componentId: string; valueOverride: string }>>(
    initial?.components.map((sc) => ({
      componentId: sc.salaryComponentId,
      valueOverride: sc.valueOverride !== null ? String(sc.valueOverride) : "",
    })) ?? [],
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const usedIds = new Set(rows.map((r) => r.componentId));
  const availableToAdd = allComponents.filter((c) => c.isActive && !usedIds.has(c.id));

  const addRow = (componentId: string) => {
    const comp = allComponents.find((c) => c.id === componentId);
    if (!comp) return;
    setRows((prev) => [...prev, { componentId, valueOverride: "" }]);
  };

  const removeRow = (idx: number) => setRows((prev) => prev.filter((_, i) => i !== idx));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const payload = {
        name,
        isDefault,
        components: rows.map((r, idx) => ({
          salaryComponentId: r.componentId,
          valueOverride: r.valueOverride !== "" ? Number(r.valueOverride) : null,
          displayOrder: idx + 1,
        })),
      };
      let result: SalaryStructure;
      if (initial) {
        const res = await apiFetch(`/salary-structure/structures/${initial.id}`, { method: "PUT", body: JSON.stringify(payload) });
        result = res.data;
      } else {
        const res = await apiFetch("/salary-structure/structures", { method: "POST", body: JSON.stringify(payload) });
        result = res.data;
      }
      onSave(result);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 pt-1">
      {error && <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>}
      <div className="grid grid-cols-2 gap-3 items-end">
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-slate-700">Structure Name</label>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Standard Staff" required />
        </div>
        <label className="flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer pb-2">
          <input type="checkbox" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} className="h-4 w-4 rounded border-slate-400" />
          Set as default structure
        </label>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium text-slate-700">Components</p>
          {availableToAdd.length > 0 && (
            <Select onValueChange={addRow}>
              <SelectTrigger className="h-8 w-52 text-xs">
                <SelectValue placeholder="+ Add component" />
              </SelectTrigger>
              <SelectContent>
                {availableToAdd.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.code} — {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
        {rows.length === 0 && (
          <p className="text-xs text-slate-400 py-2">Add components using the dropdown above.</p>
        )}
        <div className="space-y-1.5">
          {rows.map((row, idx) => {
            const comp = allComponents.find((c) => c.id === row.componentId);
            if (!comp) return null;
            const needsValue = comp.calculationType !== "residual" && comp.calculationType !== "statutory_pf";
            const isFlat = comp.calculationType === "flat";
            return (
              <div key={row.componentId} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <div className="flex-1 min-w-0">
                  <span className="font-mono text-xs font-semibold text-slate-600">{comp.code}</span>
                  <span className="ml-2 text-sm text-slate-700">{comp.name}</span>
                  <span className={`ml-2 text-[10px] font-semibold uppercase ${comp.type === "earning" ? "text-emerald-600" : "text-rose-500"}`}>
                    {comp.type}
                  </span>
                </div>
                {needsValue && (
                  <div className="flex items-center gap-1">
                    <Input
                      type="number"
                      min={0}
                      step={isFlat ? 1 : 0.01}
                      className="h-7 w-24 text-xs"
                      placeholder={isFlat ? "₹/month" : "%"}
                      value={row.valueOverride}
                      onChange={(e) => setRows((prev) => prev.map((r, i) => i === idx ? { ...r, valueOverride: e.target.value } : r))}
                    />
                    <span className="text-xs text-slate-400">{isFlat ? "₹" : "%"}</span>
                  </div>
                )}
                {!needsValue && <span className="text-xs text-slate-400">auto-computed</span>}
                <Button type="button" variant="ghost" size="sm" className="h-7 w-7 p-0 text-rose-400 hover:text-rose-600" onClick={() => removeRow(idx)}>×</Button>
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
        <Button type="submit" disabled={loading || rows.length === 0} className="gap-2">
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          {initial ? "Update" : "Create"}
        </Button>
      </div>
    </form>
  );
}

/* ─── Assignment form ────────────────────────────────────────────────────── */

interface EmployeeOption { id: string; code: string; name: string; annualCtcRupees: number; }

function AssignmentForm({
  structures,
  onSave,
}: {
  structures: SalaryStructure[];
  onSave: (a: Assignment) => void;
}) {
  const [employeeId, setEmployeeId] = useState("");
  const [structureId, setStructureId] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState(new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);

  useEffect(() => {
    apiFetch("/employees?_start=0&_end=500").then((res) => {
      const list = Array.isArray(res) ? res : (res.data ?? []);
      setEmployees(list.map((e: any) => ({
        id: String(e.id),
        code: e.employeeCode ?? e.emp_code ?? "",
        name: [e.firstName ?? e.first_name, e.lastName ?? e.last_name].filter(Boolean).join(" "),
        annualCtcRupees: e.annualCtcRupees ?? 0,
      })));
    }).catch(() => {});
  }, []);

  const selectedEmp = employees.find((e) => e.id === employeeId);
  const ctcRupees = selectedEmp?.annualCtcRupees ?? 0;
  const fmtCtc = ctcRupees > 0
    ? new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(ctcRupees)
    : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ctcRupees || ctcRupees <= 0) { setError("This employee has no Annual CTC set. Update their record first."); return; }
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch("/salary-structure/assignments", {
        method: "POST",
        body: JSON.stringify({
          employeeId,
          salaryStructureId: structureId,
          annualCtcRupees: ctcRupees,
          effectiveFrom,
        }),
      });
      onSave(res.data);
      setEmployeeId(""); setStructureId(""); setEffectiveFrom(new Date().toISOString().slice(0, 10));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to assign");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>}
      <div className="flex flex-wrap gap-3">
        <div className="flex-1 min-w-[160px] space-y-1.5">
          <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Employee</label>
          <Select value={employeeId} onValueChange={setEmployeeId} required>
            <SelectTrigger className="w-full">
              <SelectValue placeholder={employees.length === 0 ? "Loading…" : "Select employee"} />
            </SelectTrigger>
            <SelectContent>
              {employees.map((emp) => (
                <SelectItem key={emp.id} value={emp.id}>
                  <span className="font-mono text-xs font-semibold text-slate-500 mr-1.5">{emp.code}</span>
                  {emp.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex-1 min-w-[160px] space-y-1.5">
          <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Salary Structure</label>
          <Select value={structureId} onValueChange={setStructureId} required>
            <SelectTrigger className="w-full"><SelectValue placeholder="Select…" /></SelectTrigger>
            <SelectContent>
              {structures.map((s) => (
                <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex-1 min-w-[140px] space-y-1.5">
          <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Annual CTC</label>
          <div className={`flex h-9 w-full items-center rounded-md border px-3 text-sm ${fmtCtc ? "border-slate-200 bg-slate-50 text-slate-700 font-medium" : "border-dashed border-slate-300 text-slate-400"}`}>
            {fmtCtc ?? (employeeId ? "No CTC on record" : "Select an employee")}
          </div>
        </div>
        <div className="flex-1 min-w-[140px] space-y-1.5">
          <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Effective From</label>
          <Input type="date" value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)} required className="w-full" />
        </div>
      </div>
      <div className="flex justify-end">
        <Button type="submit" disabled={loading || !structureId || !employeeId || !ctcRupees} className="gap-2">
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          Assign
        </Button>
      </div>
    </form>
  );
}

/* ─── main page ──────────────────────────────────────────────────────────── */

const SalaryStructurePage = () => {
  const [components, setComponents] = useState<SalaryComponent[]>([]);
  const [structures, setStructures] = useState<SalaryStructure[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [compDialogOpen, setCompDialogOpen] = useState(false);
  const [editComp, setEditComp] = useState<SalaryComponent | undefined>();
  const [structDialogOpen, setStructDialogOpen] = useState(false);
  const [editStruct, setEditStruct] = useState<SalaryStructure | undefined>();

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [c, s, a] = await Promise.all([
        apiFetch("/salary-structure/components"),
        apiFetch("/salary-structure/structures"),
        apiFetch("/salary-structure/assignments"),
      ]);
      setComponents(c.data ?? []);
      setStructures(s.data ?? []);
      setAssignments(a.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadAll(); }, []);

  return (
    <div className="space-y-5">
      {/* header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Salary Structure</h1>
        <p className="mt-0.5 text-sm text-slate-500">
          Define earnings and deductions, build salary templates, and assign them to employees.
        </p>
      </div>

      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-20 text-sm text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin" /> Loading…
        </div>
      ) : (
        <Tabs defaultValue="components">
          <TabsList className="mb-4">
            <TabsTrigger value="components" className="gap-1.5"><Layers className="h-4 w-4" />Components ({components.length})</TabsTrigger>
            <TabsTrigger value="structures" className="gap-1.5"><ClipboardList className="h-4 w-4" />Structures ({structures.length})</TabsTrigger>
            <TabsTrigger value="assignments" className="gap-1.5"><Users className="h-4 w-4" />Assignments ({assignments.length})</TabsTrigger>
          </TabsList>

          {/* ── COMPONENTS TAB ──────────────────────────────────────────── */}
          <TabsContent value="components">
            <Card className="overflow-hidden rounded-2xl border border-slate-200 shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Salary Components</h2>
                  <p className="mt-0.5 text-xs text-slate-400">Each row represents one earnings or deduction item.</p>
                </div>
                <Dialog open={compDialogOpen} onOpenChange={(o) => { setCompDialogOpen(o); if (!o) setEditComp(undefined); }}>
                  <DialogTrigger asChild>
                    <Button size="sm" className="gap-1.5" onClick={() => setEditComp(undefined)}>
                      <Plus className="h-4 w-4" /> Add Component
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="sm:max-w-lg">
                    <DialogHeader>
                      <DialogTitle>{editComp ? "Edit Component" : "New Salary Component"}</DialogTitle>
                    </DialogHeader>
                    <ComponentForm
                      initial={editComp}
                      nextOrder={editComp ? editComp.displayOrder : components.length + 1}
                      onSave={(c) => setComponents((prev) => editComp ? prev.map((p) => p.id === c.id ? c : p) : [...prev, c])}
                      onClose={() => { setCompDialogOpen(false); setEditComp(undefined); }}
                    />
                  </DialogContent>
                </Dialog>
              </div>
              <div className="w-full overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-50 hover:bg-slate-50">
                      <TableHead className="text-xs font-semibold uppercase tracking-wider text-slate-500">Code</TableHead>
                      <TableHead className="text-xs font-semibold uppercase tracking-wider text-slate-500">Name</TableHead>
                      <TableHead className="text-xs font-semibold uppercase tracking-wider text-slate-500">Type</TableHead>
                      <TableHead className="text-xs font-semibold uppercase tracking-wider text-slate-500">Calculation</TableHead>
                      <TableHead className="text-right text-xs font-semibold uppercase tracking-wider text-slate-500">Default Value</TableHead>
                      <TableHead className="text-right text-xs font-semibold uppercase tracking-wider text-slate-500">Order</TableHead>
                      <TableHead className="w-10" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {components.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="py-16 text-center text-sm text-slate-400">
                          No components yet. Add your first salary component.
                        </TableCell>
                      </TableRow>
                    ) : (
                      components.map((c) => (
                        <TableRow key={c.id} className="hover:bg-slate-50/70 transition-colors">
                          <TableCell>
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">{c.code}</span>
                          </TableCell>
                          <TableCell className="text-sm font-medium text-slate-900">{c.name}</TableCell>
                          <TableCell>
                            <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${c.type === "earning" ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-600"}`}>
                              {c.type}
                            </span>
                          </TableCell>
                          <TableCell className="text-sm text-slate-600">{CALC_LABELS[c.calculationType]}</TableCell>
                          <TableCell className="text-right text-sm tabular-nums text-slate-600">
                            {c.calculationType === "statutory_pf" || c.calculationType === "residual"
                              ? <span className="text-slate-400 italic text-xs">auto</span>
                              : c.calculationType === "flat"
                                ? fmt(c.defaultValue)
                                : `${c.defaultValue}%`}
                          </TableCell>
                          <TableCell className="text-right text-sm text-slate-500">{c.displayOrder}</TableCell>
                          <TableCell>
                            <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-400 hover:text-slate-700"
                              onClick={() => { setEditComp(c); setCompDialogOpen(true); }}>
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </Card>
          </TabsContent>

          {/* ── STRUCTURES TAB ──────────────────────────────────────────── */}
          <TabsContent value="structures">
            <Card className="overflow-hidden rounded-2xl border border-slate-200 shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Salary Structures</h2>
                  <p className="mt-0.5 text-xs text-slate-400">Templates that group components and define how each is calculated.</p>
                </div>
                <Dialog open={structDialogOpen} onOpenChange={(o) => { setStructDialogOpen(o); if (!o) setEditStruct(undefined); }}>
                  <DialogTrigger asChild>
                    <Button size="sm" className="gap-1.5" onClick={() => setEditStruct(undefined)} disabled={components.length === 0}>
                      <Plus className="h-4 w-4" /> Add Structure
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="sm:max-w-2xl">
                    <DialogHeader>
                      <DialogTitle>{editStruct ? "Edit Structure" : "New Salary Structure"}</DialogTitle>
                    </DialogHeader>
                    <StructureForm
                      allComponents={components}
                      initial={editStruct}
                      onSave={(s) => setStructures((prev) => editStruct ? prev.map((p) => p.id === s.id ? s : p) : [...prev, s])}
                      onClose={() => { setStructDialogOpen(false); setEditStruct(undefined); }}
                    />
                  </DialogContent>
                </Dialog>
              </div>

              {structures.length === 0 ? (
                <div className="flex flex-col items-center gap-2 py-20 text-center text-sm text-slate-400">
                  <p>No structures yet.</p>
                  {components.length === 0 && <p className="text-xs">Add salary components first, then create a structure.</p>}
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {structures.map((s) => (
                    <div key={s.id} className="px-6 py-4">
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900">{s.name}</span>
                          {s.isDefault && <Badge className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-semibold text-indigo-700">Default</Badge>}
                          {s.employeeCount !== undefined && (
                            <span className="text-xs text-slate-400">{s.employeeCount} employee{s.employeeCount !== 1 ? "s" : ""}</span>
                          )}
                        </div>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-400 hover:text-slate-700"
                          onClick={() => { setEditStruct(s); setStructDialogOpen(true); }}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {s.components.map((sc) => (
                          <div key={sc.id} className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium border ${sc.component.type === "earning" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-700"}`}>
                            <span className="font-mono font-semibold">{sc.component.code}</span>
                            <span className="text-slate-500">—</span>
                            {sc.component.calculationType === "flat"
                              ? fmt(sc.valueOverride ?? sc.component.defaultValue)
                              : sc.component.calculationType === "statutory_pf" || sc.component.calculationType === "residual"
                                ? "auto"
                                : `${sc.valueOverride ?? sc.component.defaultValue}%`}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </TabsContent>

          {/* ── ASSIGNMENTS TAB ─────────────────────────────────────────── */}
          <TabsContent value="assignments">
            <div className="space-y-4">
              {/* assign form */}
              <Card className="rounded-2xl border border-slate-200 shadow-sm">
                <div className="border-b border-slate-100 px-6 py-4">
                  <h2 className="text-base font-semibold text-slate-900">Assign Salary Structure</h2>
                  <p className="mt-0.5 text-xs text-slate-400">Each employee has one active structure at a time. Assigning a new one will auto-close the previous assignment.</p>
                </div>
                <CardContent className="pt-4">
                  {structures.length === 0 ? (
                    <p className="text-sm text-slate-400">Create at least one salary structure before assigning.</p>
                  ) : (
                    <AssignmentForm
                      structures={structures}
                      onSave={(a) => setAssignments((prev) => [a, ...prev.filter((p) => !(p.employeeId === a.employeeId && p.effectiveTo === null))])}
                    />
                  )}
                </CardContent>
              </Card>

              {/* assignments table */}
              <Card className="overflow-hidden rounded-2xl border border-slate-200 shadow-sm">
                <div className="border-b border-slate-100 px-6 py-4">
                  <h2 className="text-base font-semibold text-slate-900">Current Assignments</h2>
                </div>
                <div className="w-full overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-slate-50 hover:bg-slate-50">
                        <TableHead className="text-xs font-semibold uppercase tracking-wider text-slate-500">Emp Code</TableHead>
                        <TableHead className="text-xs font-semibold uppercase tracking-wider text-slate-500">Employee</TableHead>
                        <TableHead className="text-xs font-semibold uppercase tracking-wider text-slate-500">Structure</TableHead>
                        <TableHead className="text-right text-xs font-semibold uppercase tracking-wider text-slate-500">Annual CTC</TableHead>
                        <TableHead className="text-xs font-semibold uppercase tracking-wider text-slate-500">Effective From</TableHead>
                        <TableHead className="text-xs font-semibold uppercase tracking-wider text-slate-500">Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {assignments.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={6} className="py-16 text-center text-sm text-slate-400">
                            No assignments yet.
                          </TableCell>
                        </TableRow>
                      ) : (
                        assignments.map((a) => (
                          <TableRow key={a.id} className="hover:bg-slate-50/70 transition-colors">
                            <TableCell>
                              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">{a.employeeCode}</span>
                            </TableCell>
                            <TableCell>
                              <div className="text-sm font-semibold text-slate-900">{a.employeeName}</div>
                              {a.department && <div className="text-xs text-slate-400">{a.department}</div>}
                            </TableCell>
                            <TableCell className="text-sm text-slate-700">{a.structureName}</TableCell>
                            <TableCell className="text-right text-sm tabular-nums font-medium text-slate-900">{fmt(a.annualCtcRupees)}</TableCell>
                            <TableCell className="text-sm text-slate-600">{new Date(a.effectiveFrom).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}</TableCell>
                            <TableCell>
                              <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${a.effectiveTo === null ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
                                {a.effectiveTo === null ? "Active" : "Closed"}
                              </span>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </Card>
            </div>
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
};

export default SalaryStructurePage;
