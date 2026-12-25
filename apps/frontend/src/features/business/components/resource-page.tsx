import { Plus } from "lucide-react";
import { useState } from "react";
import { useCan } from "@/features/auth";
import { Page } from "@/shared/components/page";
import { RecordList, type RecordListProps } from "@/shared/components/record-list";
import { Button } from "@/shared/components/ui/button";
import { useDeleteRecord } from "../hooks/use-business";
import type { ResourceName } from "../queries/business.keys";

interface ResourcePageProps<T>
  extends Omit<RecordListProps<T>, "canManage" | "isFixed" | "remove" | "deleteNote" | "adding" | "onAddingEnd"> {
  resource: ResourceName;
  description: string;
}

/** The page shared by clients, projects, domains and VMs. */
export function ResourcePage<T extends { id: string; name: string }>({ resource, description, ...list }: ResourcePageProps<T>) {
  const canManage = useCan()("business.manage");
  const [adding, setAdding] = useState(false);
  const remove = useDeleteRecord(resource);
  return (
    <Page
      title={list.title}
      description={description}
      actions={
        canManage && (
          <Button size="sm" onClick={() => setAdding(true)}>
            <Plus />
            Add {list.noun}
          </Button>
        )
      }
    >
      <RecordList
        {...list}
        canManage={canManage}
        remove={remove}
        deleteNote="This can't be undone. It only removes the record here, nothing outside this app."
        adding={adding}
        onAddingEnd={() => setAdding(false)}
      />
    </Page>
  );
}
