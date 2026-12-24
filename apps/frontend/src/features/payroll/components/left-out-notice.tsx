import { Link } from "react-router";
import { ROUTES } from "@/config/routes";
import { missingLeavingDate, useAllEmployees } from "@/features/employees";

/** Warns that a draft leaves out people who left without a last working day. */
export function LeftOutNotice() {
  const { data: employees = [] } = useAllEmployees();
  const people = missingLeavingDate(employees);
  if (people.length === 0) return null;
  return (
    <p role="status" className="bg-warning-soft text-warning rounded-lg px-3 py-2.5 text-sm">
      Not paid, because they are Terminated with no last working day:{" "}
      {people.map((e, i) => (
        <span key={e.id}>
          {i > 0 && ", "}
          <Link to={ROUTES.employee(e.id)} className="font-medium underline underline-offset-2">
            {e.name}
          </Link>
        </span>
      ))}
      . If they left this month, add the date and recalculate.
    </p>
  );
}
