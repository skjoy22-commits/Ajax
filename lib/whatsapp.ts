import { createHmac, timingSafeEqual } from "crypto";

export interface IncomingWhatsAppMessage {
  from: string;
  name: string;
  text: string;
  messageId: string;
  phoneNumberId?: string;
}

/**
 * Extracts normalized incoming text messages from Meta WhatsApp Cloud API webhook payload.
 */
export function parseWhatsAppWebhook(payload: unknown): IncomingWhatsAppMessage[] {
  const results: IncomingWhatsAppMessage[] = [];
  if (!payload || typeof payload !== "object") return results;

  const entries = (payload as { entry?: Array<Record<string, unknown>> }).entry ?? [];
  for (const entry of entries) {
    const changes = (entry.changes as Array<Record<string, unknown>>) ?? [];
    for (const change of changes) {
      const value = change.value as Record<string, unknown> | undefined;
      if (!value) continue;

      const metadata = value.metadata as { phone_number_id?: string } | undefined;
      const contacts = (value.contacts as Array<{ wa_id?: string; profile?: { name?: string } }>) ?? [];
      const messages = (value.messages as Array<Record<string, unknown>>) ?? [];

      for (const msg of messages) {
        if (msg.type !== "text") continue;
        const from = String(msg.from ?? "");
        const textObj = msg.text as { body?: string } | undefined;
        const body = String(textObj?.body ?? "").trim();
        if (!from || !body) continue;

        const contact = contacts.find((c) => c.wa_id === from);
        results.push({
          from,
          name: contact?.profile?.name ?? from,
          text: body,
          messageId: String(msg.id ?? ""),
          phoneNumberId: metadata?.phone_number_id,
        });
      }
    }
  }
  return results;
}

export async function sendWhatsAppText(
  toPhone: string,
  body: string,
  options?: { phoneNumberId?: string; accessToken?: string }
): Promise<{ ok: boolean; error?: string }> {
  const token = options?.accessToken ?? process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = options?.phoneNumberId ?? process.env.WHATSAPP_PHONE_NUMBER_ID;

  if (!token || !phoneNumberId) {
    console.log(`[MOCK WHATSAPP] To: ${toPhone} | Body: "${body}"`);
    return { ok: true };
  }

  const res = await fetch(
    `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: toPhone,
        type: "text",
        text: { body },
      }),
    }
  );

  if (!res.ok) {
    return { ok: false, error: `WhatsApp API ${res.status}` };
  }
  return { ok: true };
}

/**
 * Verifies Meta X-Hub-Signature-256 HMAC header using timing-safe comparison.
 */
export function verifyWhatsAppSignature(
  rawBody: string,
  signatureHeader: string | null,
  appSecret: string
): boolean {
  if (!signatureHeader || !appSecret) return false;
  const expected = "sha256=" + createHmac("sha256", appSecret).update(rawBody).digest("hex");
  const a = Buffer.from(signatureHeader);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
