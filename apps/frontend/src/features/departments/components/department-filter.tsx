import { FilterSelect } from "@/shared/components/filter-select";
import { useDepartmentOptions } from "../hooks/use-departments";

export function DepartmentFilter({ value, onChange }: { value: string; onChange: (department: string) => void }) {
  const options = useDepartmentOptions();
  return <FilterSelect label="Department" allLabel="All departments" value={value} onChange={onChange} options={options} />;
}
