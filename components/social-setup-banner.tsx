export function SocialSetupBanner({ socialReady }: { socialReady: boolean }) {
  return (
    <section aria-label="Social publishing status" className={`mb-4 rounded-2xl border p-4 shadow-[0_14px_36px_rgba(0,0,0,0.25)] sm:p-5 ${socialReady ? "border-emerald-300/50 bg-[#10251b] text-[#ecfdf5]" : "border-amber-300/60 bg-[#2b2110] text-[#fff8e1]"}`}>
      <p className="text-base font-black leading-snug text-white">
        {socialReady
          ? "Facebook, Instagram ও LinkedIn কানেক্ট করার জন্য প্রস্তুত"
          : "সরাসরি সোশ্যাল পোস্ট এখনো চালু হয়নি — Ajax admin setup বাকি"}
      </p>
      <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-zinc-100">
        {socialReady
          ? "Social & Content Calendar-এ গিয়ে Connect চাপুন, নিজের অ্যাকাউন্টে লগইন করে অনুমতি দিন এবং Page/profile বেছে নিন।"
          : "আপনাকে এখানে কোনো পাসওয়ার্ড বা token বসাতে হবে না। Ajax admin Meta ও LinkedIn developer app এবং প্রয়োজনীয় প্ল্যাটফর্ম অনুমোদন শেষ করলে Social & Content Calendar-এর কার্ডগুলোতে Connect বোতাম চালু হবে। ততক্ষণ এখানে ক্যাপশন ও খসড়া তৈরি করে রাখুন।"}
      </p>
      <a className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-[#f8fafc] px-4 text-sm font-black text-[#111827] hover:bg-white" href="/merchant/social#social-setup-guide">
        {socialReady ? "অ্যাকাউন্ট কানেক্ট করুন" : "কানেক্ট চালু হওয়ার ধাপ ও status দেখুন"} →
      </a>
    </section>
  );
}
