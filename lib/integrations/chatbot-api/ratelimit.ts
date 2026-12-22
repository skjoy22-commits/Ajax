import { createHash } from "crypto";

// Best-effort per-instance limiter. The map key is a hash, never the secret.
// Production abuse control should also be enforced at the edge/WAF.
const requestCounts = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(key: string, limit = 60, windowMs = 60_000): { allowed: boolean; remaining: number } {
  const now = Date.now();
  const bucket = createHash("sha256").update(key).digest("hex");
  if (requestCounts.size > 5000) {
    for (const [id, entry] of requestCounts) if (now > entry.resetAt) requestCounts.delete(id);
  }
  const entry = requestCounts.get(bucket);
  if (!entry || now > entry.resetAt) {
    requestCounts.set(bucket, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: limit - 1 };
  }
  if (entry.count >= limit) return { allowed: false, remaining: 0 };
  entry.count += 1;
  return { allowed: true, remaining: limit - entry.count };
}
