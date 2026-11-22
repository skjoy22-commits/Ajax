-- 0007_cron_schedules (প্রয়োগিত: ২০২৬-১১-২২, Supabase MCP)
-- প্রয়োজনীয় এক্সটেনশন: pg_cron, pg_net (দুটোই `create extension` দিয়ে চালু)
-- ক্রন → pg_net → Edge Functions। অথ: লিগ্যাসি anon JWT (publishable, verify_jwt পাস করে)।
-- নোট: এজ-ফাংশন এখনো শেয়ার্ড-সিক্রেট চেক করে না — MVP-গ্রহণযোগ্য, পর্যায় ২-এ সিক্রেট-হেডার যোগ হবে।

-- create extension if not exists pg_cron;
-- create extension if not exists pg_net;

-- রিমাইন্ডার-এনকিউ (২৪ঘ + ২ঘ উইন্ডো, ডুপ্লিকেট-গার্ড): প্রতি ৫ মিনিট
-- select cron.schedule('ajax-send-reminders', '*/5 * * * *',
--   $$select net.http_post(url := 'https://<ref>.supabase.co/functions/v1/send-reminders',
--      headers := '{"Content-Type":"application/json","Authorization":"Bearer <anon-jwt>"}'::jsonb,
--      body := '{}'::jsonb) as t$$);

-- SMS-প্রেরণ (pending কিউ প্রসেস + ব্যাকঅফ): প্রতি ৫ মিনিট (এনকিউয়ের ২ মিনিট পরে)
-- select cron.schedule('ajax-send-sms', '2-57/5 * * * *',
--   $$select net.http_post(url := 'https://<ref>.supabase.co/functions/v1/send-sms', ...)$$);

-- নিশলি ক্রেডিট-ফোরকাস্ট: প্রতিদিন ১৮:৩০ UTC (০০:৩০ বাংলাদেশ)
-- select cron.schedule('ajax-nightly-forecast', '30 18 * * *',
--   $$select net.http_post(url := 'https://<ref>.supabase.co/functions/v1/nightly-forecast', ...)$$);
