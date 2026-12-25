import { Plus } from "lucide-react";
import { useCallback, useState } from "react";
import { useSearchParams } from "react-router";
import { useCan } from "@/features/auth";
import { Page } from "@/shared/components/page";
import { SegmentedControl } from "@/shared/components/segmented-control";
import { Button } from "@/shared/components/ui/button";
import { AssignSalaryDialog } from "../components/assign-salary-dialog";
import { AssignmentsTable } from "../components/assignments-table";
import { ComponentDialog } from "../components/component-dialog";
import { ComponentsTable } from "../components/components-table";
import { DeleteDialog, type Deleting } from "../components/delete-dialog";
import { StructureDialog } from "../components/structure-dialog";
import { StructuresList } from "../components/structures-list";
import { useSalaryComponents } from "../hooks/use-salary";
import type { SalaryComponent, SalaryStructure } from "../schemas/salary.schemas";

const TABS = [
  { value: "structures", label: "Structures" },
  { value: "components", label: "Components" },
  { value: "assignments", label: "Assigned salaries" },
] as const;
type Tab = (typeof TABS)[number]["value"];

const ADD_LABELS: Record<Tab, string> = {
  structures: "Add structure",
  components: "Add component",
  assignments: "Assign salary",
};

/** "new" adds an item; an object edits it. */
type Editing<T> = T | "new" | null;

export default function SalaryStructurePage() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((t) => t.value === params.get("tab"))?.value ?? "structures";
  const canManage = useCan()("salaries.manage");
  const { data: components = [] } = useSalaryComponents();

  const [component, setComponent] = useState<Editing<SalaryComponent>>(null);
  const [structure, setStructure] = useState<Editing<SalaryStructure>>(null);
  const [deleting, setDeleting] = useState<Deleting | null>(null);
  const [assigning, setAssigning] = useState<{ salaryStructureId?: string } | null>(null);

  // Kept the same between renders, because the table's columns depend on it.
  const deleteComponent = useCallback(({ id, name }: SalaryComponent) => setDeleting({ kind: "component", id, name }), []);

  const add = () => {
    if (tab === "components") setComponent("new");
    else if (tab === "structures") setStructure("new");
    else setAssigning({});
  };

  return (
    <Page
      title="Salary structure"
      description="Set what goes into a salary, group it into structures, and assign them to employees."
      actions={
        canManage && (
          <Button size="sm" onClick={add}>
            <Plus />
            {ADD_LABELS[tab]}
          </Button>
        )
      }
    >
      <SegmentedControl label="Section" value={tab} onChange={(value) => setParams({ tab: value }, { replace: true })} options={TABS} />
      {tab === "structures" && (
        <StructuresList
          onEdit={setStructure}
          onDelete={({ id, name }) => setDeleting({ kind: "structure", id, name })}
          onAssign={(salaryStructureId) => setAssigning({ salaryStructureId })}
        />
      )}
      {tab === "components" && <ComponentsTable onEdit={setComponent} onDelete={deleteComponent} />}
      {tab === "assignments" && <AssignmentsTable />}

      {component && (
        <ComponentDialog
          component={component === "new" ? null : component}
          nextOrder={Math.max(0, ...components.map((c) => c.displayOrder)) + 1}
          onClose={() => setComponent(null)}
        />
      )}
      {structure && (
        <StructureDialog
          structure={structure === "new" ? null : structure}
          components={components}
          onClose={() => setStructure(null)}
        />
      )}
      {deleting && <DeleteDialog item={deleting} onClose={() => setDeleting(null)} />}
      {assigning && <AssignSalaryDialog {...assigning} onClose={() => setAssigning(null)} />}
    </Page>
  );
}
