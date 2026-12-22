export function cleanString(value: unknown, maxLength: number): string {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

export function finiteAmount(
  value: unknown,
  options: { min?: number; max?: number } = {}
): number | null {
  const amount = typeof value === "number" ? value : Number(value);
  const min = options.min ?? 0;
  const max = options.max ?? 10_000_000;
  if (!Number.isFinite(amount) || amount < min || amount > max) return null;
  return Math.round(amount * 100) / 100;
}

export function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
  );
}

export function oneOf<T extends readonly string[]>(
  value: unknown,
  allowed: T
): T[number] | null {
  return typeof value === "string" && (allowed as readonly string[]).includes(value)
    ? (value as T[number])
    : null;
}
