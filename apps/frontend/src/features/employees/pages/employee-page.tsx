import { IndianRupee, Pencil } from "lucide-react";
import { useState } from "react";
import { useParams } from "react-router";
import { ROUTES } from "@/config/routes";
import { useCan } from "@/features/auth";
import { EmployeeTaxPanel } from "@/features/deductions";
import { EmployeeLoginPanel } from "@/features/logins";
import { AssignmentsTable, AssignSalaryDialog, describeSalary, useCurrentSalaries } from "@/features/salary-structure";
import { DetailList } from "@/shared/components/detail-list";
import { Page } from "@/shared/components/page";
import { Panel } from "@/shared/components/panel";
import { ErrorState, PageLoader } from "@/shared/components/states";
import { Button } from "@/shared/components/ui/button";
import { formatDate } from "@/shared/utils/format";
import { EditEmployeeSheet } from "../components/edit-employee-sheet";
import { EmployeeStatusBadge, PfBadge } from "../components/employee-badges";
import { EMPLOYMENT_TYPES, GENDERS, labelOf } from "../constants/employee-options";
import { useEmployee } from "../hooks/use-employees";

const PARENTS = [{ label: "Employees", to: ROUTES.employees }];

export default function EmployeePage() {
  const { id = "" } = useParams();
  const can = useCan();
  const seesSalaries = can("salaries.view");
  const { data: employee, error, refetch } = useEmployee(id);
  const { data: salaries, error: salariesError, refetch: refetchSalaries } = useCurrentSalaries();
  const [dialog, setDialog] = useState<"edit" | "salary" | null>(null);

  if (!employee) {
    return (
      <Page title="Employee" parents={PARENTS}>
        {error ? <ErrorState error={error} onRetry={refetch} /> : <PageLoader />}
      </Page>
    );
  }

  const salary = salaries?.get(employee.id);
  const address = [employee.addressLine1, employee.city, employee.state, employee.pincode].filter(Boolean).join(", ");

  return (
    <Page
      title={employee.name}
      description={[employee.employeeCode, employee.designation, employee.department].filter(Boolean).join(" · ")}
      parents={PARENTS}
      actions={
        <>
          {can("employees.manage") && (
            <Button variant="outline" size="sm" onClick={() => setDialog("edit")}>
              <Pencil />
              Edit details
            </Button>
          )}
          {can("salaries.manage") && (
            <Button size="sm" onClick={() => setDialog("salary")}>
              <IndianRupee />
              Set salary
            </Button>
          )}
        </>
      }
    >
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Job">
          <DetailList
            items={[
              { label: "Status", value: <EmployeeStatusBadge status={employee.status} /> },
              { label: "Employment type", value: labelOf(EMPLOYMENT_TYPES, employee.employmentType) },
              { label: "Joined", value: formatDate(employee.dateOfJoining) },
              { label: "Department", value: employee.department },
              { label: "Designation", value: employee.designation },
              { label: "Work location", value: employee.workLocation },
              ...(employee.dateOfLeaving ? [{ label: "Last working day", value: formatDate(employee.dateOfLeaving) }] : []),
            ]}
          />
        </Panel>
        {seesSalaries && (
          <Panel title="Current salary">
            {salariesError ? (
              <ErrorState error={salariesError} onRetry={refetchSalaries} />
            ) : (
              <DetailList
                items={[
                  { label: "Provident Fund", value: salaries && <PfBadge salary={salary} /> },
                  { label: "Paid by", value: salary?.assignment.structureName },
                  { label: "Salary", value: salary && describeSalary(salary.assignment) },
                  { label: "Since", value: salary && formatDate(salary.assignment.effectiveFrom) },
                ]}
              />
            )}
          </Panel>
        )}
        <Panel title="Personal details">
          <DetailList
            items={[
              { label: "Date of birth", value: formatDate(employee.dateOfBirth) },
              { label: "Gender", value: labelOf(GENDERS, employee.gender) },
              { label: "Phone", value: employee.phone },
              { label: "Personal email", value: employee.personalEmail },
              { label: "Address", value: address },
            ]}
          />
        </Panel>
        <Panel title="Tax, PF and bank">
          <DetailList
            items={[
              { label: "PAN", value: employee.panNumber },
              { label: "PF number", value: employee.pfNumber },
              { label: "ESI number", value: employee.esiNumber },
              { label: "Bank", value: employee.bankName },
              { label: "IFSC", value: employee.ifscCode },
            ]}
          />
        </Panel>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <EmployeeLoginPanel employeeId={employee.id} name={employee.name} hasLeft={employee.status === "terminated"} />
        {seesSalaries && <EmployeeTaxPanel employeeId={employee.id} name={employee.name} />}
      </div>
      {seesSalaries && <AssignmentsTable employeeId={employee.id} />}

      {dialog === "edit" && <EditEmployeeSheet employee={employee} onClose={() => setDialog(null)} />}
      {dialog === "salary" && <AssignSalaryDialog employee={employee} onClose={() => setDialog(null)} />}
    </Page>
  );
}
