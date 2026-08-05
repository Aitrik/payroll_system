"use client";

import { useState, useEffect } from "react";
import { useCreate, useNotification } from "@refinedev/core";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SheetClose } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { API_URL } from "@/providers/constants";

type Props = { onCreated?: () => void };

const EMPLOYMENT_TYPES = [
  { value: "full_time", label: "Full Time" },
  { value: "part_time", label: "Part Time" },
  { value: "contract", label: "Contract" },
  { value: "intern", label: "Intern" },
];

const STATUSES = [
  { value: "active", label: "Active" },
  { value: "probation", label: "Probation" },
  { value: "on_leave", label: "On Leave" },
  { value: "terminated", label: "Terminated" },
];

const GENDERS = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
  { value: "other", label: "Other" },
];

const Field = ({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) => (
  <div className={cn("flex flex-col gap-1.5", className)}>
    <Label className="text-sm font-medium">{label}</Label>
    {children}
  </div>
);

const Select = ({ value, onChange, options, placeholder }: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  placeholder?: string;
}) => (
  <select
    value={value}
    onChange={(e) => onChange(e.target.value)}
    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
  >
    {placeholder && <option value="">{placeholder}</option>}
    {options.map((o) => (
      <option key={o.value} value={o.value}>{o.label}</option>
    ))}
  </select>
);

interface SalaryStructureOption { id: string; name: string; }

async function apiFetch(path: string, opts?: RequestInit) {
  const res = await fetch(`${API_URL}${path}`, {
    ...opts,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(opts?.headers ?? {}) },
  });
  if (!res.ok) throw new Error(`API error ${res.status}`);
  return res.json();
}

export const AddEmployeeForm: React.FC<Props> = ({ onCreated }) => {
  const { open } = useNotification();
  const { mutate: create, mutation } = useCreate();
  const [structures, setStructures] = useState<SalaryStructureOption[]>([]);
  const [salaryStructureId, setSalaryStructureId] = useState("");

  useEffect(() => {
    apiFetch("/salary-structure/structures").then((res) => {
      setStructures((res.data ?? []).map((s: any) => ({ id: s.id, name: s.name })));
      const def = (res.data ?? []).find((s: any) => s.isDefault);
      if (def) setSalaryStructureId(def.id);
    }).catch(() => {});
  }, []);

  const [form, setForm] = useState({
    workEmail: "",
    password: "",
    firstName: "",
    lastName: "",
    dateOfBirth: "",
    gender: "",
    phone: "",
    personalEmail: "",
    addressLine1: "",
    city: "",
    state: "",
    pincode: "",
    department: "",
    designation: "",
    employmentType: "full_time",
    dateOfJoining: "",
    status: "active",
    annualCtcRupees: "",
    basicSalaryRupees: "",
    panNumber: "",
    pfNumber: "",
    esiNumber: "",
    bankName: "",
    ifscCode: "",
  });

  const set = (field: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const setVal = (field: keyof typeof form) => (v: string) =>
    setForm((prev) => ({ ...prev, [field]: v }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.firstName || !form.lastName || !form.dateOfJoining || !form.workEmail || !form.password) {
      open?.({ type: "error", message: "Missing required fields", description: "First name, last name, work email, password, and date of joining are required." });
      return;
    }

    create(
      {
        resource: "employees",
        values: {
          ...form,
          annualCtcRupees: form.annualCtcRupees ? parseInt(form.annualCtcRupees, 10) : 0,
          basicSalaryRupees: form.basicSalaryRupees ? parseInt(form.basicSalaryRupees, 10) : 0,
          gender: form.gender || undefined,
          dateOfBirth: form.dateOfBirth || undefined,
        },
      },
      {
        onSuccess: async (data: any) => {
          const employeeId = data?.data?.id ?? data?.id;
          const ctc = parseInt(form.annualCtcRupees, 10);
          if (employeeId && salaryStructureId && ctc > 0) {
            try {
              await apiFetch("/salary-structure/assignments", {
                method: "POST",
                body: JSON.stringify({
                  employeeId: String(employeeId),
                  salaryStructureId,
                  annualCtcRupees: ctc,
                  effectiveFrom: form.dateOfJoining || new Date().toISOString().slice(0, 10),
                }),
              });
            } catch {
              // assignment failure is non-fatal — employee was still created
            }
          }
          open?.({ type: "success", message: "Employee added", description: "The employee record was created successfully." });
          onCreated?.();
        },
        onError: (err: any) => {
          open?.({ type: "error", message: "Failed to create", description: err?.message ?? "Could not create employee." });
        },
      },
    );
  };

  return (
    <div className="w-full h-full flex flex-col">
      <div className="bg-primary text-white px-6 py-4 flex items-center justify-between shrink-0">
        <div>
          <h2 className="text-white font-semibold text-base">Add Employee</h2>
          <p className="text-primary-foreground/70 text-xs mt-0.5">Fill in employee master details</p>
        </div>
        <SheetClose asChild>
          <Button variant="ghost" size="sm" className="text-white hover:bg-white/10">✕</Button>
        </SheetClose>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
        <Tabs defaultValue="personal" className="flex flex-col flex-1 overflow-hidden">
          <TabsList className="mx-6 mt-4 shrink-0">
            <TabsTrigger value="personal">Personal</TabsTrigger>
            <TabsTrigger value="employment">Employment</TabsTrigger>
            <TabsTrigger value="salary">Salary & Compliance</TabsTrigger>
          </TabsList>

          <div className="flex-1 overflow-y-auto px-6 pb-6 pt-4 space-y-4">
            {/* Personal Tab */}
            <TabsContent value="personal" className="space-y-4 mt-0">
              <div className="grid grid-cols-2 gap-3">
                <Field label="First Name *">
                  <Input value={form.firstName} onChange={set("firstName")} placeholder="John" required />
                </Field>
                <Field label="Last Name *">
                  <Input value={form.lastName} onChange={set("lastName")} placeholder="Doe" required />
                </Field>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Date of Birth">
                  <Input type="date" value={form.dateOfBirth} onChange={set("dateOfBirth")} />
                </Field>
                <Field label="Gender">
                  <Select value={form.gender} onChange={setVal("gender")} options={GENDERS} placeholder="Select gender" />
                </Field>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Phone">
                  <Input value={form.phone} onChange={set("phone")} placeholder="+91 98765 43210" />
                </Field>
                <Field label="Personal Email">
                  <Input type="email" value={form.personalEmail} onChange={set("personalEmail")} placeholder="john@gmail.com" />
                </Field>
              </div>

              <Field label="Address">
                <Input value={form.addressLine1} onChange={set("addressLine1")} placeholder="House / Street" />
              </Field>

              <div className="grid grid-cols-3 gap-3">
                <Field label="City">
                  <Input value={form.city} onChange={set("city")} placeholder="Mumbai" />
                </Field>
                <Field label="State">
                  <Input value={form.state} onChange={set("state")} placeholder="Maharashtra" />
                </Field>
                <Field label="Pincode">
                  <Input value={form.pincode} onChange={set("pincode")} placeholder="400001" />
                </Field>
              </div>
            </TabsContent>

            {/* Employment Tab */}
            <TabsContent value="employment" className="space-y-4 mt-0">
              <div className="border-b pb-4 space-y-3">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Portal Access</p>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Work Email *">
                    <Input type="email" value={form.workEmail} onChange={set("workEmail")} placeholder="john@company.com" required />
                  </Field>
                  <Field label="Password *">
                    <Input type="password" value={form.password} onChange={set("password")} placeholder="Min. 8 characters" required />
                  </Field>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Department">
                  <Input value={form.department} onChange={set("department")} placeholder="Engineering" />
                </Field>
                <Field label="Designation">
                  <Input value={form.designation} onChange={set("designation")} placeholder="Software Engineer" />
                </Field>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Employment Type">
                  <Select value={form.employmentType} onChange={setVal("employmentType")} options={EMPLOYMENT_TYPES} />
                </Field>
                <Field label="Status">
                  <Select value={form.status} onChange={setVal("status")} options={STATUSES} />
                </Field>
              </div>

              <Field label="Date of Joining *">
                <Input type="date" value={form.dateOfJoining} onChange={set("dateOfJoining")} required />
              </Field>
            </TabsContent>

            {/* Salary & Compliance Tab */}
            <TabsContent value="salary" className="space-y-4 mt-0">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Annual CTC (₹)">
                  <Input
                    type="number"
                    min={0}
                    value={form.annualCtcRupees}
                    onChange={set("annualCtcRupees")}
                    placeholder="1200000"
                  />
                </Field>
                <Field label="Salary Structure">
                  <select
                    value={salaryStructureId}
                    onChange={(e) => setSalaryStructureId(e.target.value)}
                    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
                  >
                    <option value="">None</option>
                    {structures.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </Field>
              </div>
              <p className="text-xs text-muted-foreground -mt-2">CTC and structure will be auto-assigned on employee creation.</p>

              <div className="grid grid-cols-2 gap-3">
                <Field label="PAN Number">
                  <Input value={form.panNumber} onChange={set("panNumber")} placeholder="ABCDE1234F" className="uppercase" />
                </Field>
                <Field label="PF Number">
                  <Input value={form.pfNumber} onChange={set("pfNumber")} placeholder="MH/BAN/0012345" />
                </Field>
              </div>

              <Field label="ESI Number">
                <Input value={form.esiNumber} onChange={set("esiNumber")} placeholder="31-00-123456-000-0001" />
              </Field>

              <div className="border-t pt-4">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Bank Details</p>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Bank Name">
                    <Input value={form.bankName} onChange={set("bankName")} placeholder="HDFC Bank" />
                  </Field>
                  <Field label="IFSC Code">
                    <Input value={form.ifscCode} onChange={set("ifscCode")} placeholder="HDFC0001234" className="uppercase" />
                  </Field>
                </div>
              </div>
            </TabsContent>
          </div>
        </Tabs>

        <div className="px-6 py-4 border-t flex justify-end gap-2 shrink-0 bg-card">
          <SheetClose asChild>
            <Button type="button" variant="outline" size="sm">Cancel</Button>
          </SheetClose>
          <Button type="submit" size="sm" className="bg-primary text-white" disabled={mutation.isPending}>
            {mutation.isPending ? "Saving…" : "Add Employee"}
          </Button>
        </div>
      </form>
    </div>
  );
};

AddEmployeeForm.displayName = "AddEmployeeForm";
