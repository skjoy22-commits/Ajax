"use client";

import { useEffect } from "react";

// ম্যাজিক-লিংক কলব্যাক: implicit flow — টোকেন URL-ফ্র্যাগমেন্টে থাকে,
// তাই ব্রাউজার-ক্লায়েন্টেই সেশন ধরতে হয় (supabase-js নিজেই পড়ে)।
export default function CallbackClient({
  loadingText,
  failUrl,
}: {
  loadingText: string;
  failUrl: string;
}) {
  useEffect(() => {
    let tries = 0;
    const timer = setInterval(async () => {
      tries += 1;
      try {
        const { createClient } = await import("@/lib/supabase/client");
        const { data } = await createClient().auth.getSession();
        if (data.session) {
          clearInterval(timer);
          window.location.replace("/merchant");
          return;
        }
      } catch {
        // retry
      }
      if (tries >= 10) {
        clearInterval(timer);
        window.location.replace(failUrl);
      }
    }, 350);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <p className="text-sm text-ink-800">{loadingText}</p>
    </main>
  );
}