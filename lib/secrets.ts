/**
 * Display-safe mask for a secret. Never returns enough characters to
 * reconstruct the original value.
 */
export function maskSecret(secret?: string | null): string {
  if (!secret) return "Not configured";
  if (secret.length <= 8) return "••••••••";
  return `${secret.slice(0, 4)}••••••••${secret.slice(-4)}`;
}

export const MASKED_SECRET_PLACEHOLDER = "••••••••••••••••";
