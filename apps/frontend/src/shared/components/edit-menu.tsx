import { MoreHorizontal } from "lucide-react";
import { Button } from "./ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./ui/dropdown-menu";

interface EditMenuProps {
  name: string;
  /** Why it can't be deleted, such as "has employees". */
  inUse?: string | null;
  editLabel?: string;
  onEdit: () => void;
  onDelete: () => void;
}

/** The "…" menu at the end of a row, with Edit and Delete. */
export function EditMenu({ name, inUse, editLabel = "Edit", onEdit, onDelete }: EditMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${name}`}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={onEdit}>{editLabel}</DropdownMenuItem>
        <DropdownMenuItem disabled={!!inUse} onSelect={onDelete}>
          {inUse ? `Delete (${inUse})` : "Delete"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
