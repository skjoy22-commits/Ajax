"use client";

import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";

// ম্যাজিক-লিংক কলব্যাক: ইমেইলের লিংক এখানেই ফেরে (implicit flow —
// টোকেন URL-ফ্র্যাগমেন্টে থাকে, তাই ব্রাউজার-ক্লায়েন্টেই সেশন ধরতে হয়)।
// createBrowserClient নিজেই URL-এর টোকেন পড়ে কুকিতে সেশন বসায়।
export default function AuthCallbackPage() {
  useEffect(() => {
    let tries = 0;
    const timer = setInterval(async () => {
      tries += 1;
      try {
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
        window.location.replace(
          "/login?err=" +
            encodeURIComponent(
              "লিংক কাজ করেনি বা মেয়াদ শেষ — আবার ইমেইল দিয়ে কোড/লিংক নিন"
            )
        );
      }
    }, 350);
    return () => clearInterval(timer);
  }, []);

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <p className="text-sm text-ink-800">লগইন হচ্ছে…</p>
    </main>
  );
}
