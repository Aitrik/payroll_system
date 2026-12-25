import { useCan } from "@/features/auth";
import { EditMenu } from "@/shared/components/edit-menu";
import { Panel } from "@/shared/components/panel";
import { ErrorState, PageLoader } from "@/shared/components/states";
import { StatusBadge } from "@/shared/components/status-badge";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import { CALCULATION_LABELS } from "../constants/calculation-types";
import { BASIC_ONLY } from "../constants/pay-options";
import { useSalaryStructures } from "../hooks/use-salary";
import type { SalaryStructure } from "../schemas/salary.schemas";
import { describeValue, structureHasPf } from "../service/salary.service";

interface StructuresListProps {
  onEdit: (structure: SalaryStructure) => void;
  onDelete: (structure: SalaryStructure) => void;
  /** Gets the structure's ID, or BASIC_ONLY. */
  onAssign: (salaryStructureId: string) => void;
}

export function StructuresList({ onEdit, onDelete, onAssign }: StructuresListProps) {
  const { data, error, refetch } = useSalaryStructures();
  const canManage = useCan()("salaries.manage");
  if (error && !data) return <Panel><ErrorState error={error} onRetry={refetch} /></Panel>;
  if (!data) return <PageLoader />;
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      <BasicOnlyCard onAssign={canManage ? () => onAssign(BASIC_ONLY) : undefined} />
      {data.map((structure) => (
        <Panel key={structure.id}>
          <div className="flex h-full flex-col">
          <div className="mb-4 flex items-start justify-between gap-2">
            <div className="min-w-0 space-y-2">
              <h2 className="truncate text-[15px] font-semibold">{structure.name}</h2>
              <div className="flex flex-wrap gap-1.5">
                <StatusBadge tone={structureHasPf(structure) ? "info" : "secondary"}>
                  {structureHasPf(structure) ? "PF" : "No PF"}
                </StatusBadge>
                {structure.isDefault && <Badge variant="outline">Default</Badge>}
              </div>
            </div>
            {canManage && (
              <EditMenu
                name={structure.name}
                inUse={structure.employeeCount ? "has employees" : undefined}
                onEdit={() => onEdit(structure)}
                onDelete={() => onDelete(structure)}
              />
            )}
          </div>
          <ul className="space-y-2.5 text-sm">
            {structure.components.map((row) => (
              <li key={row.id} className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate">
                  {row.component.name}{" "}
                  <span className="text-muted-foreground text-[13px]">
                    {row.component.calculationType === "statutory_pf" ? "12% of Basic" : CALCULATION_LABELS[row.component.calculationType]}
                  </span>
                </span>
                <span className="shrink-0 font-medium tabular-nums">
                  {row.component.type === "deduction" && "− "}
                  {describeValue(row.component, row.valueOverride)}
                </span>
              </li>
            ))}
          </ul>
          {canManage && <AssignButton onClick={() => onAssign(structure.id)} />}
          </div>
        </Panel>
      ))}
    </div>
  );
}

function AssignButton({ onClick }: { onClick: () => void }) {
  return (
    <div className="mt-auto pt-4">
      <Button variant="outline" size="sm" onClick={onClick}>
        Assign to an employee
      </Button>
    </div>
  );
}

/** Not a saved structure: the amount and PF are set for each employee. */
function BasicOnlyCard({ onAssign }: { onAssign?: () => void }) {
  return (
    <Panel>
      <div className="flex h-full flex-col">
        <h2 className="text-[15px] font-semibold">Basic only</h2>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <StatusBadge tone="secondary">PF on or off</StatusBadge>
          <Badge variant="outline">Built in</Badge>
        </div>
        <p className="text-muted-foreground mt-4 text-sm">
          A fixed amount every month, with no CTC and no other components. You set the amount and PF for each employee.
        </p>
        {onAssign && <AssignButton onClick={onAssign} />}
      </div>
    </Panel>
  );
}
