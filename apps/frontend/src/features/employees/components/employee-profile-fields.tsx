import type { ReactNode } from "react";
import type { Control } from "react-hook-form";
import type { z } from "zod";
import { DepartmentField } from "@/features/departments";
import { DesignationField, WorkLocationField } from "@/features/masters";
import { FormSection, SelectField, TextField } from "@/shared/components/form-fields";
import { EMPLOYEE_STATUSES, EMPLOYMENT_TYPES, GENDERS } from "../constants/employee-options";
import type { editEmployeeSchema, Employee } from "../schemas/employee.schemas";

/** The fields that adding and editing an employee share. */
type ProfileInput = z.input<typeof editEmployeeSchema>;
type ProfileControl = Control<ProfileInput, unknown, unknown>;

export function profileDefaults(employee?: Employee): ProfileInput {
  return {
    employeeCode: employee?.employeeCode ?? "",
    firstName: employee?.firstName ?? "",
    lastName: employee?.lastName ?? "",
    dateOfBirth: employee?.dateOfBirth ?? "",
    gender: employee?.gender ?? "",
    phone: employee?.phone ?? "",
    personalEmail: employee?.personalEmail ?? "",
    addressLine1: employee?.addressLine1 ?? "",
    city: employee?.city ?? "",
    state: employee?.state ?? "",
    pincode: employee?.pincode ?? "",
    department: employee?.department ?? "",
    designation: employee?.designation ?? "",
    employmentType: employee?.employmentType ?? "full_time",
    dateOfJoining: employee?.dateOfJoining ?? "",
    dateOfLeaving: employee?.dateOfLeaving ?? "",
    status: employee?.status ?? "active",
    workLocation: employee?.workLocation ?? "",
    panNumber: employee?.panNumber ?? "",
    pfNumber: employee?.pfNumber ?? "",
    esiNumber: employee?.esiNumber ?? "",
    bankName: employee?.bankName ?? "",
    ifscCode: employee?.ifscCode ?? "",
  };
}

export function JobFields({ control, children }: { control: ProfileControl; children?: ReactNode }) {
  return (
    <FormSection title="Job">
      <DepartmentField control={control} name="department" />
      <DesignationField control={control} name="designation" />
      <WorkLocationField control={control} name="workLocation" />
      <SelectField control={control} name="employmentType" label="Employment type" options={EMPLOYMENT_TYPES} />
      <SelectField control={control} name="status" label="Status" options={EMPLOYEE_STATUSES} />
      <TextField control={control} name="dateOfJoining" label="Joined on" type="date" />
      {children}
    </FormSection>
  );
}

export function PersonalFields({ control }: { control: ProfileControl }) {
  return (
    <FormSection title="Personal details">
      <TextField control={control} name="dateOfBirth" label="Date of birth" type="date" optional />
      <SelectField control={control} name="gender" label="Gender" options={GENDERS} optional />
      <TextField control={control} name="phone" label="Phone" type="tel" optional />
      <TextField control={control} name="personalEmail" label="Personal email" type="email" optional />
      <TextField control={control} name="addressLine1" label="Address" optional className="sm:col-span-2" />
      <TextField control={control} name="city" label="City" optional />
      <TextField control={control} name="state" label="State" optional />
      <TextField control={control} name="pincode" label="PIN code" inputMode="numeric" maxLength={6} optional />
    </FormSection>
  );
}

export function StatutoryFields({ control }: { control: ProfileControl }) {
  return (
    <FormSection title="Tax, PF and bank">
      <TextField control={control} name="panNumber" label="PAN" maxLength={10} optional className="[&_input]:uppercase" />
      <TextField control={control} name="pfNumber" label="PF number" hint="For records. The salary structure decides PF." optional />
      <TextField control={control} name="esiNumber" label="ESI number" optional />
      <TextField control={control} name="bankName" label="Bank name" optional />
      <TextField control={control} name="ifscCode" label="IFSC" maxLength={11} optional className="[&_input]:uppercase" />
    </FormSection>
  );
}
