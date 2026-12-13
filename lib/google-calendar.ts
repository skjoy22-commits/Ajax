export interface BusyInterval {
  startMs: number;
  endMs: number;
}

/**
 * Fetches busy intervals from Google Calendar FreeBusy API for a specific UTC date (YYYY-MM-DD).
 * Returns an empty array on network/auth failure so booking storefront never breaks.
 */
export async function fetchGoogleCalendarBusySlots(
  accessToken: string,
  calendarId: string,
  dateStr: string
): Promise<BusyInterval[]> {
  if (!accessToken || !dateStr) return [];

  const timeMin = `${dateStr}T00:00:00Z`;
  const timeMax = `${dateStr}T23:59:59Z`;

  try {
    const res = await fetch("https://www.googleapis.com/calendar/v3/freeBusy", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        timeMin,
        timeMax,
        items: [{ id: calendarId || "primary" }],
      }),
    });

    if (!res.ok) return [];
    const data = await res.json();
    const busyList =
      (data?.calendars?.[calendarId || "primary"]?.busy as Array<{
        start?: string;
        end?: string;
      }>) ?? [];

    return busyList
      .map((item) => ({
        startMs: item.start ? new Date(item.start).getTime() : NaN,
        endMs: item.end ? new Date(item.end).getTime() : NaN,
      }))
      .filter((i) => Number.isFinite(i.startMs) && Number.isFinite(i.endMs) && i.endMs > i.startMs);
  } catch {
    return [];
  }
}

/**
 * Merges external busy intervals into existing booking busy ranges.
 */
export function mergeBusyRanges(
  existing: Array<[number, number]>,
  external: BusyInterval[]
): Array<[number, number]> {
  return [...existing, ...external.map((e): [number, number] => [e.startMs, e.endMs])];
}
