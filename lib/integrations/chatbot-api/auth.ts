import { createClient } from "@/lib/supabase/server";
import { checkRateLimit } from "./ratelimit";

export interface AuthenticatedMerchant {
  id: string;
  name: string;
  slug: string;
  advance_percent: number;
  cancel_policy: string;
  slot_minutes: number;
  key: string;
}

export type AuthResult =
  | { success: true; merchant: AuthenticatedMerchant }
  | { success: false; status: number; error: string };

export async function authenticateIntegrationRequest(
  request: Request
): Promise<AuthResult> {
  const authHeader = request.headers.get("authorization");
  const customHeader = request.headers.get("x-integration-key");

  let key: string | null = null;
  if (authHeader?.startsWith("Bearer ")) {
    key = authHeader.slice(7).trim();
  } else if (customHeader) {
    key = customHeader.trim();
  }

  if (!key || key.length < 32 || key.length > 160) {
    return {
      success: false,
      status: 401,
      error: "Missing or invalid integration key",
    };
  }

  // রেট-লিমিট চেক
  const rl = checkRateLimit(key);
  if (!rl.allowed) {
    return {
      success: false,
      status: 429,
      error: "Rate limit exceeded (max 60 requests/min)",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_merchant_by_key", {
    p_key: key,
  });

  if (error || !data) {
    return {
      success: false,
      status: 401,
      error: "Invalid or inactive integration key",
    };
  }

  return {
    success: true,
    merchant: {
      id: data.id,
      name: data.name,
      slug: data.slug,
      advance_percent: data.advance_percent ?? 0,
      cancel_policy: data.cancel_policy ?? "",
      slot_minutes: data.slot_minutes ?? 30,
      key,
    },
  };
}
