import { describe, expect, it } from "vitest";

function hasSlotOverlap(
  existingStart: Date,
  existingEnd: Date,
  newStart: Date,
  newEnd: Date
): boolean {
  return existingStart < newEnd && newStart < existingEnd;
}

describe("Slot Lock and Overlap Prevention", () => {
  const existingStart = new Date("2026-11-25T10:00:00Z");
  const existingEnd = new Date("2026-11-25T10:30:00Z");

  it("detects exact duplicate slot", () => {
    const newStart = new Date("2026-11-25T10:00:00Z");
    const newEnd = new Date("2026-11-25T10:30:00Z");
    expect(hasSlotOverlap(existingStart, existingEnd, newStart, newEnd)).toBe(true);
  });

  it("detects partial overlapping slot (starts inside)", () => {
    const newStart = new Date("2026-11-25T10:15:00Z");
    const newEnd = new Date("2026-11-25T10:45:00Z");
    expect(hasSlotOverlap(existingStart, existingEnd, newStart, newEnd)).toBe(true);
  });

  it("detects enclosing slot", () => {
    const newStart = new Date("2026-11-25T09:45:00Z");
    const newEnd = new Date("2026-11-25T10:45:00Z");
    expect(hasSlotOverlap(existingStart, existingEnd, newStart, newEnd)).toBe(true);
  });

  it("allows adjacent non-overlapping slots", () => {
    const beforeStart = new Date("2026-11-25T09:30:00Z");
    const beforeEnd = new Date("2026-11-25T10:00:00Z");
    expect(hasSlotOverlap(existingStart, existingEnd, beforeStart, beforeEnd)).toBe(false);

    const afterStart = new Date("2026-11-25T10:30:00Z");
    const afterEnd = new Date("2026-11-25T11:00:00Z");
    expect(hasSlotOverlap(existingStart, existingEnd, afterStart, afterEnd)).toBe(false);
  });
});
