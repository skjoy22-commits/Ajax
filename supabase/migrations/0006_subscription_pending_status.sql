-- 0006_subscription_pending_status (প্রয়োগিত: ২০২৬-১১-২২, Supabase MCP)
-- বিলিং-পেজ TrxID জমায় status='pending' লেখে (verified=false);
-- পুরনো চেক-কনস্ট্রেইন্ট শুধু active/expired মানত — জমা দিলেই ব্যর্থ হত।
ALTER TABLE public.subscriptions
  DROP CONSTRAINT subscriptions_status_check;
ALTER TABLE public.subscriptions
  ADD CONSTRAINT subscriptions_status_check
  CHECK (status = ANY (ARRAY['pending'::text, 'active'::text, 'expired'::text, 'cancelled'::text]));
