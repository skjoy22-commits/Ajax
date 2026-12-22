import { describe, expect, it } from "vitest";
import { buildTrend, compare, dhakaDateKey, dhakaDayStart, sortAttention } from "@/lib/merchant-home";

describe("merchant home helpers", () => {
  it("uses Asia/Dhaka day boundaries", () => {
    // 2026-12-22 20:30 UTC = 2026-12-23 02:30 Dhaka
    const now = new Date("2026-12-22T20:30:00Z");
    expect(dhakaDateKey(now)).toBe("2026-12-23");
    expect(dhakaDayStart(now).toISOString()).toBe("2026-12-22T18:00:00.000Z");
  });

  it("buckets trend by Dhaka date", () => {
    const now = new Date("2026-12-22T10:00:00Z"); // 16:00 Dhaka
    const trend = buildTrend(["2026-12-22T19:00:00Z"], ["2026-12-16T10:00:00Z"], now);
    // booking is 2026-12-23 Dhaka -> outside window ending 22nd
    expect(trend.at(-1)).toEqual({ key: "2026-12-22", bookings: 0, enquiries: 0 });
    expect(trend[0].enquiries).toBe(1);
  });

  it("never invents comparison percentage from zero base", () => {
    expect(compare(5, 0)).toEqual({ delta: 5, pct: null });
    expect(compare(15, 10)).toEqual({ delta: 5, pct: 50 });
  });

  it("sorts attention by severity and caps", () => {
    const items = sortAttention([
      { id: "a", severity: "low", title: "a", detail: "", href: "/", action: "x" },
      { id: "b", severity: "critical", title: "b", detail: "", href: "/", action: "x" },
      { id: "c", severity: "high", title: "c", detail: "", href: "/", action: "x", count: 0 },
    ]);
    expect(items.map((i) => i.id)).toEqual(["b", "a"]);
  });
});
