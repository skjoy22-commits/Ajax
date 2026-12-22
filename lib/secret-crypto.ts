import { createCipheriv, createDecipheriv, randomBytes } from "crypto";

/**
 * App-level AES-256-GCM encryption for merchant BYOK/calendar secrets.
 * AJAX_SECRET_ENCRYPTION_KEY must be base64 for exactly 32 random bytes.
 * Stored format: v1.<iv>.<authTag>.<ciphertext> (base64url parts).
 */
function encryptionKey(): Buffer | null {
  const raw = process.env.AJAX_SECRET_ENCRYPTION_KEY;
  if (!raw) return null;
  try {
    const key = Buffer.from(raw, "base64");
    return key.length === 32 ? key : null;
  } catch {
    return null;
  }
}

export function isSecretEncryptionConfigured(): boolean {
  return encryptionKey() !== null;
}

export function encryptSecret(plaintext: string): string | null {
  const key = encryptionKey();
  if (!key || !plaintext) return null;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ["v1", iv.toString("base64url"), tag.toString("base64url"), ciphertext.toString("base64url")].join(".");
}

export function decryptSecret(stored: string | null | undefined): string | null {
  if (!stored) return null;
  // Legacy plaintext migrated from old columns: owner-only RPC may return it
  // to the server so existing BYOK keeps working until re-saved encrypted.
  if (!stored.startsWith("v1.")) return stored;
  const key = encryptionKey();
  if (!key) return null;
  const parts = stored.split(".");
  if (parts.length !== 4 || parts.slice(1).some((part) => !/^[A-Za-z0-9_-]+$/.test(part))) return null;
  // Reject non-canonical base64url so appended characters cannot be ignored.
  if (parts.slice(1).some((part) => Buffer.from(part, "base64url").toString("base64url") !== part)) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(parts[1], "base64url"));
    decipher.setAuthTag(Buffer.from(parts[2], "base64url"));
    return Buffer.concat([
      decipher.update(Buffer.from(parts[3], "base64url")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    return null;
  }
}
