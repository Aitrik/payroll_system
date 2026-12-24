import { MoreHorizontal } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/shared/components/ui/dropdown-menu";

interface EditMenuProps {
  name: string;
  /** Why it can't be deleted, such as "has employees". */
  inUse?: string;
  onEdit: () => void;
  onDelete: () => void;
}

export function EditMenu({ name, inUse, onEdit, onDelete }: EditMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${name}`}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={onEdit}>Edit</DropdownMenuItem>
        <DropdownMenuItem disabled={!!inUse} onSelect={onDelete}>
          {inUse ? `Delete (${inUse})` : "Delete"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
