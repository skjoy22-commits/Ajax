export interface ServiceItem {
  id: string;
  name: string;
  price_mode: "fixed" | "range" | "starts" | "quote";
  price_min: number;
  price_max: number | null;
  duration_min: number;
  category: string | null;
  includes: string | null;
  active: boolean;
}

export interface ServicesResponse {
  merchant_id: string;
  merchant_name: string;
  services: ServiceItem[];
}

export interface BookingHourItem {
  weekday: number;
  start_time: string;
  end_time: string;
}

export interface PoliciesResponse {
  merchant_id: string;
  advance_percent: number;
  cancel_policy: string;
  slot_minutes: number;
  booking_hours: BookingHourItem[];
}

export interface ReplyRequest {
  conversation_id: string;
  body: string;
}

export interface ReplyResponse {
  success: boolean;
  message_id: string;
  conversation_id: string;
}

export interface ReceiptRequest {
  model: string;
  tokens_in: number;
  tokens_out: number;
  credits: number;
  latency_ms: number;
  action?: string;
  conversation_id?: string;
}

export interface ReceiptResponse {
  success: boolean;
  receipt_id: string;
}
