-- 0005_sms_queue_pending_status (প্রয়োগিত: ২০২৬-১১-২২, Supabase MCP)
-- কোড-বেস (Edge Functions + lib/sms) 'pending' স্টেটাস ব্যবহার করে;
-- পুরনো চেক-কনস্ট্রেইন্ট শুধু queued/sent/failed মানত — প্রথম ইনসার্টেই ব্যর্থ হত।
ALTER TABLE public.sms_queue
  DROP CONSTRAINT sms_queue_status_check;
ALTER TABLE public.sms_queue
  ADD CONSTRAINT sms_queue_status_check
  CHECK (status = ANY (ARRAY['pending'::text, 'queued'::text, 'sent'::text, 'failed'::text]));
