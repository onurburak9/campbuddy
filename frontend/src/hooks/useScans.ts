import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { scans } from "../api/scans";
import { queryKeys } from "./queryKeys";
import type { ScanCreatePayload, ScanUpdatePayload } from "../types";

export function useScans() {
  // Refetched each minute so the list's "checked N min ago" picks up new runs.
  return useQuery({ queryKey: queryKeys.scans, queryFn: scans.list, refetchInterval: 60_000 });
}

export function useScan(id: number | null) {
  return useQuery({
    queryKey: id ? queryKeys.scan(id) : ["scans", "none"],
    queryFn: () => scans.get(id as number),
    enabled: id != null,
  });
}

export function useScanStats(id: number | null) {
  return useQuery({
    queryKey: id ? queryKeys.stats(id) : ["scans", "none", "stats"],
    queryFn: () => scans.stats(id as number),
    enabled: id != null,
    refetchInterval: (query) =>
      query.state.data && query.state.data.total_runs === 0 ? 5000 : false,
  });
}

export function useScanDailyStats(id: number | null, days: number) {
  return useQuery({
    queryKey: id ? queryKeys.dailyStats(id, days) : ["scans", "none", "stats", "daily"],
    queryFn: () => scans.dailyStats(id as number, days),
    enabled: id != null,
  });
}

export function useCreateScan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: ScanCreatePayload) => scans.create(payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.scans }),
  });
}

export function useUpdateScan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: ScanUpdatePayload }) =>
      scans.update(id, payload),
    onSuccess: (scan) => {
      // The saved scan right away, so a form opened next starts from it.
      qc.setQueryData(queryKeys.scan(scan.id), scan);
      qc.invalidateQueries({ queryKey: queryKeys.scans });
      qc.invalidateQueries({ queryKey: queryKeys.scan(scan.id) });
    },
  });
}

export function useDeleteScan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => scans.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.scans }),
  });
}

export function usePauseScan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => scans.pause(id),
    onSuccess: (scan) => {
      qc.invalidateQueries({ queryKey: queryKeys.scans });
      qc.invalidateQueries({ queryKey: queryKeys.scan(scan.id) });
    },
  });
}

export function useResumeScan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => scans.resume(id),
    onSuccess: (scan) => {
      qc.invalidateQueries({ queryKey: queryKeys.scans });
      qc.invalidateQueries({ queryKey: queryKeys.scan(scan.id) });
    },
  });
}
