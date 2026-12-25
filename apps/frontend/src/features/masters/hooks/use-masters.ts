import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { mastersApi } from "../api/masters.api";
import type { Designation, Holiday, LeaveType, WorkLocation } from "../schemas/masters.schemas";

interface Rows {
  designations: Designation;
  workLocations: WorkLocation;
  holidays: Holiday;
  leaveTypes: LeaveType;
}
export type MasterList = keyof Rows;
const SETUP_KEY = ["masters", "setup"] as const;

export const useMaster = <K extends MasterList>(list: K) =>
  useQuery<Rows[K][]>({
    queryKey: ["masters", list],
    // Each list has its own type of rows, which TypeScript can't follow through the index.
    queryFn: mastersApi[list].list as unknown as () => Promise<Rows[K][]>,
  });

export const useSetup = () => useQuery({ queryKey: SETUP_KEY, queryFn: mastersApi.setup });

/** Names, holidays and leave types show all over the app, so everything loaded is refreshed. */
export function useSaveMaster<K extends MasterList>(list: K) {
  type Save = (typeof mastersApi)[K]["save"];
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: mastersApi[list].save as unknown as (input: Parameters<Save>[0]) => Promise<Rows[K]>,
    meta: { silent: true },
    onSuccess: ({ name }, { id }) => {
      toast.success(id ? `${name} saved` : `${name} added`);
      return queryClient.invalidateQueries();
    },
  });
}

export function useAddHolidays() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: mastersApi.addHolidays,
    meta: { silent: true },
    onSuccess: ({ added }) => {
      toast.success(added === 1 ? "1 holiday added" : `${added} holidays added`);
      return queryClient.invalidateQueries();
    },
  });
}

export function useDeleteMaster(list: MasterList) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: mastersApi[list].remove,
    onSuccess: (_result, { name }) => {
      toast.success(`${name} deleted`);
      return queryClient.invalidateQueries();
    },
  });
}

export function useSaveSetup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: mastersApi.saveSetup,
    meta: { silent: true },
    onSuccess: (setup) => {
      toast.success("Saved");
      queryClient.setQueryData(SETUP_KEY, setup);
      // Turning attendance on also adds it to the menu, which comes with the session.
      return queryClient.invalidateQueries();
    },
  });
}
