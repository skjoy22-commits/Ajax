/**
 * Pure helpers for the merchant executive home.
 * Business day is Asia/Dhaka (UTC+6, no DST). All boundaries returned as UTC instants.
 */
export const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

export function dhakaDayStart(now = new Date()): Date {
  const shifted = new Date(now.getTime() + DHAKA_OFFSET_MS);
  const startShifted = Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate());
  return new Date(startShifted - DHAKA_OFFSET_MS);
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

export function dhakaDateKey(date: Date): string {
  return new Date(date.getTime() + DHAKA_OFFSET_MS).toISOString().slice(0, 10);
}

export function dhakaWeekday(now = new Date()): number {
  return new Date(now.getTime() + DHAKA_OFFSET_MS).getUTCDay();
}

export function dhakaMonthStart(now = new Date()): Date {
  const shifted = new Date(now.getTime() + DHAKA_OFFSET_MS);
  return new Date(Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), 1) - DHAKA_OFFSET_MS);
}

export interface TrendPoint { key: string; bookings: number; enquiries: number }

/** Bucket ISO timestamps into the last `days` Dhaka calendar days ending today. */
export function buildTrend(
  bookingTimes: string[],
  enquiryTimes: string[],
  now = new Date(),
  days = 7
): TrendPoint[] {
  const start = addDays(dhakaDayStart(now), -(days - 1));
  const points: TrendPoint[] = Array.from({ length: days }, (_, i) => ({
    key: dhakaDateKey(addDays(start, i)),
    bookings: 0,
    enquiries: 0,
  }));
  const index = new Map(points.map((p, i) => [p.key, i]));
  for (const iso of bookingTimes) {
    const i = index.get(dhakaDateKey(new Date(iso)));
    if (i !== undefined) points[i].bookings += 1;
  }
  for (const iso of enquiryTimes) {
    const i = index.get(dhakaDateKey(new Date(iso)));
    if (i !== undefined) points[i].enquiries += 1;
  }
  return points;
}

export type AttentionSeverity = "critical" | "high" | "medium" | "low";
export interface AttentionItem {
  id: string;
  severity: AttentionSeverity;
  title: string;
  detail: string;
  href: string;
  action: string;
  count?: number;
}

const SEVERITY_RANK: Record<AttentionSeverity, number> = { critical: 0, high: 1, medium: 2, low: 3 };

export function sortAttention(items: AttentionItem[], cap = 6): AttentionItem[] {
  return [...items]
    .filter((i) => (i.count ?? 1) > 0)
    .sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity])
    .slice(0, cap);
}

/** Comparison label data: null when base is zero (never invent a percentage). */
export function compare(current: number, previous: number): { delta: number; pct: number | null } {
  return { delta: current - previous, pct: previous > 0 ? Math.round(((current - previous) / previous) * 100) : null };
}

export function ageHours(iso: string | null | undefined, now = new Date()): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return null;
  return Math.max(0, Math.floor((now.getTime() - t) / 3600000));
}
