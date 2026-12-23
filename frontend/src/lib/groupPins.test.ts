import { describe, expect, it } from "vitest";
import { groupPins, pinFace } from "./groupPins";
import type { MapCampground, PinKind } from "./scanMap";

const at = (id: number, x: number, y = 0) => ({ id, x, y });
const ids = (groups: { id: number }[][]) => groups.map((g) => g.map((p) => p.id));

describe("groupPins", () => {
  it("joins pins that would overlap and leaves others alone", () => {
    expect(ids(groupPins([at(1, 0), at(2, 10), at(3, 100)], (p) => p))).toEqual([[1, 2], [3]]);
  });
  it("joins pins at the same spot", () => {
    expect(ids(groupPins([at(1, 5, 5), at(2, 5, 5)], (p) => p))).toEqual([[1, 2]]);
  });
  it("gives the same groups whatever order they arrive in", () => {
    const pins = [at(1, 0), at(2, 20), at(3, 40), at(4, 60)];
    expect(ids(groupPins([...pins].reverse(), (p) => p))).toEqual(ids(groupPins(pins, (p) => p)));
  });
  it("handles an empty list", () => expect(groupPins([], () => ({ x: 0, y: 0 }))).toEqual([]));
});

let next = 100;
const cg = (kind: PinKind, name = "X", id = next++): MapCampground => ({ id, name, kind, latitude: 1, longitude: 1 });
const many = (n: number, kind: PinKind) => Array.from({ length: n }, () => cg(kind));

describe("pinFace in the wizard", () => {
  it.each([
    [[cg("watched", "Upper Pines")], "watched", "", "Upper Pines, watched"],
    [[cg("available", "Wawona")], "available", "", "Wawona, not watched"],
    [[cg("unmonitored", "Dardanelle")], "unmonitored", "", "Dardanelle, can't be booked online"],
    [many(4, "watched"), "watched", "4", "4 campgrounds, 4 watched. Zoom in"],
    [[...many(1, "watched"), ...many(3, "available")], "watched", "1/4", "4 campgrounds, 1 watched. Zoom in"],
    [many(2, "available"), "available", "2", "2 campgrounds, none watched. Zoom in"],
    [[...many(2, "watched"), ...many(5, "unmonitored")], "watched", "2", "7 campgrounds, 2 watched. Zoom in"],
    [many(3, "unmonitored"), "unmonitored", "3", "3 campgrounds, none can be booked online. Zoom in"],
  ])("%#", (group, tone, text, label) => expect(pinFace(group)).toEqual({ tone, text, label }));
});

describe("pinFace on the scan page", () => {
  const a = cg("watched", "Upper Pines", 1);
  const b = cg("watched", "Wawona", 2);
  it.each([
    [[a], [[1, 3]], "open", "3", "Upper Pines, 3 sites open"],
    [[a], [[1, 1]], "open", "1", "Upper Pines, 1 site open"],
    [[a], [], "watched", "", "Upper Pines, nothing open"],
    [[a, b], [[1, 3], [2, 1]], "open", "4", "2 campgrounds, 4 sites open. Zoom in"],
    [[a, b], [], "watched", "2", "2 campgrounds, nothing open. Zoom in"],
  ] as [MapCampground[], [number, number][], string, string, string][])("%#", (group, open, tone, text, label) =>
    expect(pinFace(group, new Map(open))).toEqual({ tone, text, label }));
});
