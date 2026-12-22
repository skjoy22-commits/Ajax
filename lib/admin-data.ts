import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { arePaymentsEnabled } from "@/lib/subscription";
import { isValidEncryptionKey } from "@/lib/social";
import type { AdminSnapshot } from "@/lib/admin";

export async function requirePlatformAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login?next=%2Fadmin");
  const { data: isAdmin, error } = await supabase.rpc("admin_is_admin");
  if (error || isAdmin !== true) redirect("/merchant?admin=forbidden");
  return { supabase, user };
}

export const getAdminSnapshot = cache(async (): Promise<{
  snapshot: AdminSnapshot | null;
  setupError: string | null;
  paymentsEnabled: boolean;
}> => {
  const { supabase } = await requirePlatformAdmin();
  const { data, error } = await supabase.rpc("admin_snapshot");
  if (error || !data) {
    return {
      snapshot: null,
      setupError: "Admin database migration 0023 এখনো apply হয়নি অথবা admin_snapshot RPC পাওয়া যাচ্ছে না। Live data দেখানো হচ্ছে না।",
      paymentsEnabled: arePaymentsEnabled(),
    };
  }
  return { snapshot: data as AdminSnapshot, setupError: null, paymentsEnabled: arePaymentsEnabled() };
});

export function paymentReadiness(paymentsEnabled: boolean, snapshot: AdminSnapshot | null) {
  const manualConfigured = Boolean(
    process.env.AJAX_BKASH_MERCHANT_NUMBER?.trim() || process.env.AJAX_NAGAD_MERCHANT_NUMBER?.trim()
  );
  const bkashConfigured = Boolean(
    process.env.BKASH_APP_KEY?.trim() && process.env.BKASH_APP_SECRET?.trim() &&
    process.env.BKASH_USERNAME?.trim() && process.env.BKASH_PASSWORD?.trim()
  );
  return {
    appPaymentsEnabled: paymentsEnabled,
    dbPaymentsEnabled: Boolean(snapshot?.payments_enabled_db),
    manualNumberConfigured: manualConfigured,
    bkashCheckoutConfigured: bkashConfigured,
    encryptionKeyConfigured: isValidEncryptionKey(process.env.AJAX_SECRET_ENCRYPTION_KEY),
    cronSecretConfigured: Boolean(process.env.AJAX_CRON_SECRET?.trim()),
  };
}
