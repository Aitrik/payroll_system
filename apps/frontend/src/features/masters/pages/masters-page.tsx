import { ListChecks, Plus } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useSearchParams } from "react-router";
import { Page } from "@/shared/components/page";
import { SegmentedControl } from "@/shared/components/segmented-control";
import { Button } from "@/shared/components/ui/button";
import { HolidayListSheet } from "../components/holiday-list-sheet";
import { DesignationList, HolidayList, LeaveTypeList, WorkLocationList, type MasterListProps } from "../components/master-lists";
import { EmployeeCodePanel, WeekPanel } from "../components/setup-panels";

interface Section {
  value: string;
  label: string;
  /** What the page's button adds, for sections with a list. */
  adds?: string;
  /** Opens a ready-made list to choose from. */
  fromList?: (onClose: () => void) => ReactNode;
  render: (list: MasterListProps) => ReactNode;
}

const SECTIONS: Section[] = [
  { value: "designations", label: "Designations", adds: "designation", render: (list) => <DesignationList {...list} /> },
  { value: "locations", label: "Work locations", adds: "work location", render: (list) => <WorkLocationList {...list} /> },
  {
    value: "attendance",
    label: "Attendance and holidays",
    adds: "holiday",
    fromList: (onClose) => <HolidayListSheet onClose={onClose} />,
    render: (list) => (
      <>
        <WeekPanel />
        <HolidayList {...list} />
      </>
    ),
  },
  { value: "leave", label: "Leave types", adds: "leave type", render: (list) => <LeaveTypeList {...list} /> },
  { value: "codes", label: "Employee codes", render: () => <EmployeeCodePanel /> },
];

export default function MastersPage() {
  const [params, setParams] = useSearchParams();
  const [adding, setAdding] = useState<"one" | "list" | null>(null);
  const stopAdding = () => setAdding(null);
  const section = SECTIONS.find((s) => s.value === params.get("tab")) ?? SECTIONS[0];
  return (
    <Page
      title="Masters"
      description="The lists and rules your company uses across the app."
      actions={
        section.adds && (
          <>
            {section.fromList && (
              <Button size="sm" variant="outline" onClick={() => setAdding("list")}>
                <ListChecks />
                Add from list
              </Button>
            )}
            <Button size="sm" onClick={() => setAdding("one")}>
              <Plus />
              Add {section.adds}
            </Button>
          </>
        )
      }
    >
      <div className="overflow-x-auto pb-1">
        <SegmentedControl label="Section" value={section.value} onChange={(tab) => setParams({ tab }, { replace: true })} options={SECTIONS} />
      </div>
      <div key={section.value} className="space-y-4">
        {section.render({ adding: adding === "one", onAddingEnd: stopAdding })}
        {adding === "list" && section.fromList?.(stopAdding)}
      </div>
    </Page>
  );
}
