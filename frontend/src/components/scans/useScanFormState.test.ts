import { describe, it, expect } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useScanFormState } from "./useScanFormState";
import type { Scan } from "../../types";

describe("useScanFormState", () => {
  it("builds a create payload from selected id items", () => {
    const { result } = renderHook(() => useScanFormState());
    act(() => {
      result.current.set("provider", "RecreationDotGov");
      result.current.set("recAreaIds", [{ id: 2991, name: "Yosemite" }, { id: 2992, name: "Sequoia" }]);
      result.current.set("windows", [{ start_date: "2026-07-01", end_date: "2026-07-03" }]);
      result.current.set("nights", 2);
    });
    const payload = result.current.toScanCreatePayload();
    expect(payload.rec_area_ids).toEqual([2991, 2992]);
    expect(payload.search_windows).toHaveLength(1);
    expect(payload.nights).toBe(2);
  });

  it("defaults auto_book to false in the create payload", () => {
    const { result } = renderHook(() => useScanFormState());
    expect(result.current.toScanCreatePayload().auto_book).toBe(false);
  });

  it("pre-fills autoBook from an existing scan and sends auto_book on update only when changed", () => {
    const scan = { auto_book: true } as unknown as Scan;
    const { result } = renderHook(() => useScanFormState(scan));
    expect(result.current.state.autoBook).toBe(true);
    expect(result.current.toScanUpdatePayload()).not.toHaveProperty("auto_book");
    act(() => result.current.set("autoBook", false));
    expect(result.current.toScanUpdatePayload().auto_book).toBe(false);
  });

  it("omits empty id fields as null", () => {
    const { result } = renderHook(() => useScanFormState());
    const payload = result.current.toScanCreatePayload();
    expect(payload.campground_ids).toBeNull();
    expect(payload.campsite_ids).toBeNull();
  });

  it("omits equipment_types as null when none are selected", () => {
    const { result } = renderHook(() => useScanFormState());
    const payload = result.current.toScanCreatePayload();
    expect(payload.equipment_types).toBeNull();
  });

  it("includes selected equipment_types in the create payload", () => {
    const { result } = renderHook(() => useScanFormState());
    act(() => {
      result.current.set("equipmentTypes", ["tent", "horse"]);
    });
    const payload = result.current.toScanCreatePayload();
    expect(payload.equipment_types).toEqual(["tent", "horse"]);
  });

  it("pre-fills equipmentTypes from an existing scan", () => {
    const scan = { equipment_types: ["rv"] } as unknown as Scan;
    const { result } = renderHook(() => useScanFormState(scan));
    expect(result.current.state.equipmentTypes).toEqual(["rv"]);
  });

  it("sends site_preferences as null when none are picked", () => {
    const { result } = renderHook(() => useScanFormState());
    expect(result.current.toScanCreatePayload().site_preferences).toBeNull();
  });

  it("pre-fills site preferences, and clearing them sends null on update", () => {
    const scan = { site_preferences: { shade: "must", water: "nice" } } as unknown as Scan;
    const { result } = renderHook(() => useScanFormState(scan));
    expect(result.current.toScanUpdatePayload().site_preferences).toEqual({ shade: "must", water: "nice" });
    act(() => result.current.set("sitePreferences", {}));
    expect(result.current.toScanUpdatePayload().site_preferences).toBeNull();
  });

  it("pre-fills id fields from an existing scan with a fallback 'ID {n}' label", () => {
    const scan = {
      rec_area_ids: [2991],
      campground_ids: [232447],
      campsite_ids: null,
    } as unknown as Scan;
    const { result } = renderHook(() => useScanFormState(scan));
    expect(result.current.state.recAreaIds).toEqual([{ id: 2991, name: "ID 2991" }]);
    expect(result.current.state.campgroundIds).toEqual([{ id: 232447, name: "ID 232447" }]);
    expect(result.current.state.campsiteIds).toEqual([]);
  });
});
