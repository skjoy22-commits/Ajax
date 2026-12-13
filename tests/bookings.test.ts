import { describe, expect, it } from "vitest";
import { canTransition, TRANSITIONS } from "../lib/bookings";

describe("booking status transitions", () => {
  it("pending → confirmed allowed", () => {
    expect(canTransition("pending", "confirmed")).toBe(true);
  });
  it("confirmed → done allowed", () => {
    expect(canTransition("confirmed", "done")).toBe(true);
  });
  it("confirmed → cancelled allowed", () => {
    expect(canTransition("confirmed", "cancelled")).toBe(true);
  });
  it("pending → done NOT allowed (must confirm first)", () => {
    expect(canTransition("pending", "done")).toBe(false);
  });
  it("cancelled is terminal", () => {
    expect(TRANSITIONS.cancelled).toHaveLength(0);
    expect(canTransition("cancelled", "confirmed")).toBe(false);
  });
  it("done is terminal", () => {
    expect(TRANSITIONS.done).toHaveLength(0);
    expect(canTransition("done", "cancelled")).toBe(false);
  });
  it("confirmed → no_show allowed and no_show is terminal", () => {
    expect(canTransition("confirmed", "no_show")).toBe(true);
    expect(TRANSITIONS.no_show).toHaveLength(0);
    expect(canTransition("no_show", "confirmed")).toBe(false);
  });
  it("unknown from-state rejected", () => {
    expect(canTransition("bogus", "done")).toBe(false);
  });
});
