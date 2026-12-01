import { fetchApi } from "./client";
import type { AdminCartSummary, AdminConfig, AdminUser, AdminScan, AdminScanDetail, Scan, ScanResult, ScanRun } from "../types";

export const admin = {
  listUsers: () => fetchApi<AdminUser[]>("/admin/users"),
  listScans: () => fetchApi<AdminScan[]>("/admin/scans"),
  getScan: (id: number) => fetchApi<AdminScanDetail>(`/admin/scans/${id}`),
  listScanRuns: (id: number, page = 1, pageSize = 20, outcome?: string, startedAfter?: string) =>
    fetchApi<ScanRun[]>(
      `/admin/scans/${id}/runs?page=${page}&page_size=${pageSize}` +
        (outcome ? `&outcome=${outcome}` : "") +
        (startedAfter ? `&started_after=${encodeURIComponent(startedAfter)}` : ""),
    ),
  listScanResults: (id: number, page = 1, pageSize = 100) =>
    fetchApi<ScanResult[]>(`/admin/scans/${id}/results?page=${page}&page_size=${pageSize}`),
  listScanAlerts: (id: number, page = 1, pageSize = 100) =>
    fetchApi<ScanResult[]>(`/admin/scans/${id}/alerts?page=${page}&page_size=${pageSize}`),
  scanCartSummary: (id: number, days = 7) => fetchApi<AdminCartSummary>(`/admin/scans/${id}/cart-summary?days=${days}`),
  cartSummary: (days = 1) => fetchApi<AdminCartSummary>(`/admin/cart-summary?days=${days}`),
  config: () => fetchApi<AdminConfig>("/admin/config"),
  pauseScan: (id: number) => fetchApi<Scan>(`/admin/scans/${id}/pause`, { method: "POST" }),
  resumeScan: (id: number) => fetchApi<Scan>(`/admin/scans/${id}/resume`, { method: "POST" }),
  deleteScan: (id: number) => fetchApi<void>(`/admin/scans/${id}`, { method: "DELETE" }),
};
