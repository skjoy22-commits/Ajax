// বুকিং-স্টেট মেশিন — বিশুদ্ধ ফাংশন (ইউনিট-টেস্টেবল)
export const TRANSITIONS: Record<string, string[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["done", "cancelled", "no_show"],
  cancelled: [],
  done: [],
  no_show: [],
};

export function canTransition(from: string, to: string): boolean {
  return (TRANSITIONS[from] ?? []).includes(to);
}
