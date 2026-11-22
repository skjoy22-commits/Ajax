import { createClient } from "@/lib/supabase/server";

export interface SmsPayload {
  merchantId: string;
  toPhone: string;
  body: string;
  bookingId?: string;
  sendAt?: Date;
}

export interface SmsSendResult {
  success: boolean;
  gatewayMessageId?: string;
  error?: string;
}

export interface SmsProvider {
  send(to: string, message: string): Promise<SmsSendResult>;
}

/** লোকাল ডেভেলপমেন্ট ও টেস্টের জন্য মক SMS প্রোভাইডার */
export class MockSmsProvider implements SmsProvider {
  async send(to: string, message: string): Promise<SmsSendResult> {
    console.log(`[MOCK SMS] To: ${to} | Body: "${message}"`);
    return {
      success: true,
      gatewayMessageId: `mock-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    };
  }
}

/** বাংলাদেশের বাল্ক SMS গেটওয়ে অ্যাডাপ্টার (Greenweb/BulkSMSBD ইত্যাদি) */
export class BangladeshiGatewayProvider implements SmsProvider {
  private apiKey: string;
  private senderId: string;
  private endpoint: string;

  constructor(apiKey: string, senderId: string, endpoint?: string) {
    this.apiKey = apiKey;
    this.senderId = senderId;
    this.endpoint = endpoint || "https://api.smsnet24.com/send";
  }

  async send(to: string, message: string): Promise<SmsSendResult> {
    try {
      const normalizedPhone = to.startsWith("+88")
        ? to.slice(3)
        : to.startsWith("88")
        ? to.slice(2)
        : to;

      const res = await fetch(this.endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          api_key: this.apiKey,
          sender_id: this.senderId,
          number: normalizedPhone,
          message,
        }),
      });

      if (!res.ok) {
        return { success: false, error: `HTTP ${res.status}: ${res.statusText}` };
      }

      const data = await res.json();
      return { success: true, gatewayMessageId: data.id ?? data.message_id };
    } catch (err: unknown) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "SMS send failed",
      };
    }
  }
}

/** পরিবেশ ভেরিয়েবল অনুযায়ী উপযুক্ত প্রোভাইডার নির্বাচন */
export function getSmsProvider(): SmsProvider {
  const apiKey = process.env.SMS_API_KEY;
  const senderId = process.env.SMS_SENDER_ID;
  const endpoint = process.env.SMS_ENDPOINT;

  if (apiKey && senderId) {
    return new BangladeshiGatewayProvider(apiKey, senderId, endpoint);
  }
  return new MockSmsProvider();
}

/** Supabase sms_queue টেবিলে রিমাইন্ডার শিডিউল করার হেল্পার */
export async function queueSms(payload: SmsPayload) {
  const supabase = await createClient();
  const sendAtIso = payload.sendAt ? payload.sendAt.toISOString() : new Date().toISOString();

  return await supabase.from("sms_queue").insert({
    merchant_id: payload.merchantId,
    to_phone: payload.toPhone,
    body: payload.body,
    booking_id: payload.bookingId ?? null,
    send_at: sendAtIso,
    status: "pending",
    attempts: 0,
  });
}
