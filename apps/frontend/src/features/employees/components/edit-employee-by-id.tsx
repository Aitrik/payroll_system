import { toast } from "sonner";
import { useEffect } from "react";
import { toApiError } from "@/shared/api";
import { useEmployee } from "../hooks/use-employees";
import { EditEmployeeSheet } from "./edit-employee-sheet";

/** Loads the full record first, because lists hide most of the PAN and other numbers. */
export function EditEmployeeById({ id, onClose }: { id: string; onClose: () => void }) {
  const { data: employee, error } = useEmployee(id);
  useEffect(() => {
    if (!error) return;
    toast.error(toApiError(error).message);
    onClose();
  }, [error, onClose]);
  return employee ? <EditEmployeeSheet employee={employee} onClose={onClose} /> : null;
}
