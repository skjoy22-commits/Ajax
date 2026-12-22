import type { Locale } from "@/lib/i18n";

/**
 * Per-industry (vertical) profile: the vocabulary, dashboard tagline and module
 * visibility that make the whole workspace adapt to the industry a merchant
 * chose at signup. Unknown types fall back to `general_service`.
 */

export interface VerticalNoun {
  en: string;
  bn: string;
}

export interface VerticalProfile {
  id: string;
  name: VerticalNoun;
  /** Dashboard hero + storefront one-liner */
  tagline: VerticalNoun;
  vocab: {
    service: VerticalNoun;
    servicePlural: VerticalNoun;
    booking: VerticalNoun;
    bookingPlural: VerticalNoun;
    customer: VerticalNoun;
    customerPlural: VerticalNoun;
  };
  /** Mitra AI's role line for this industry — injected into every chat prompt */
  mitraPersona: VerticalNoun;
  /** Industry-specific customer FAQs auto-seeded into the Mitra knowledge base */
  faqSeeds: Array<VerticalNoun>;
  modules: {
    /** Sidebar "Courses" module — education verticals only */
    courses: boolean;
  };
}

/**
 * Per-industry Mitra identity + knowledge-base seeds. Declared separately so
 * each vertical's AI wiring lives in one compact block.
 */
type MitraExtra = {
  persona: [string, string];
  faqs: Array<[string, string]>;
};

const MITRA_EXTRAS: Record<string, MitraExtra> = {
  beauty_parlour: {
    persona: [
      "You manage bookings for a beauty parlour — bridal makeup, facials and client care are your domain.",
      "তুমি একটি বিউটি পার্লারের বুকিং ম্যানেজার — ব্রাইডাল মেকআপ, ফেসিয়াল ও ক্লায়েন্ট সেবা তোমার কাজ।",
    ],
    faqs: [
      ["What are your bridal makeup packages?", "ব্রাইডাল মেকআপ প্যাকেজ কী কী আছে?"],
      ["Do you offer home service?", "হোম সার্ভিস আছে কি?"],
      ["How far ahead should I book party makeup?", "পার্টি মেকআপ কত দিন আগে বুক করা উচিত?"],
    ],
  },
  mens_salon: {
    persona: [
      "You manage bookings for a men's grooming salon — haircuts, beard styling and groom packages.",
      "তুমি একটি মেনস সেলুনের বুকিং ম্যানেজার — হেয়ারকাট, দাড়ি স্টাইলিং ও গ্রুম প্যাকেজ।",
    ],
    faqs: [
      ["How much is a haircut?", "হেয়ারকাটের দাম কত?"],
      ["What's included in the groom package?", "গ্রুম প্যাকেজে কী কী থাকে?"],
      ["Can I walk in without an appointment?", "অ্যাপয়েন্টমেন্ট ছাড়া সরাসরি আসা যাবে?"],
    ],
  },
  coaching_centre: {
    persona: [
      "You manage a coaching centre — batches, admissions, trial classes and student enquiries.",
      "তুমি একটি কোচিং সেন্টার পরিচালনা করো — ব্যাচ, ভর্তি, ট্রায়াল ক্লাস ও শিক্ষার্থীর জিজ্ঞাসা।",
    ],
    faqs: [
      ["How do I get admitted to a batch?", "ব্যাচে ভর্তি হব কীভাবে?"],
      ["What is the monthly fee?", "মাসিক ফি কত?"],
      ["Is there a free trial class?", "ফ্রি ট্রায়াল ক্লাস আছে কি?"],
    ],
  },
  doctor_chamber: {
    persona: [
      "You manage a doctor's chamber — patient serials, consultation slots and follow-up visits.",
      "তুমি একজন ডাক্তারের চেম্বার ম্যানেজার — রোগীর সিরিয়াল, কনসালটেশন স্লট ও ফলো-আপ।",
    ],
    faqs: [
      ["How do I get a serial?", "সিরিয়াল কীভাবে দেব?"],
      ["What is the consultation fee?", "কনসালটেশন ফি কত?"],
      ["Where is the chamber located?", "চেম্বার কোথায় অবস্থিত?"],
    ],
  },
  photography: {
    persona: [
      "You manage bookings for a photography studio — weddings, portraits and event shoots.",
      "তুমি একটি ফটোগ্রাফি স্টুডিওর বুকিং ম্যানেজার — ওয়েডিং, পোর্ট্রেট ও ইভেন্ট শুট।",
    ],
    faqs: [
      ["What does wedding coverage cost?", "ওয়েডিং কাভারেজের দাম কত?"],
      ["How long does photo delivery take?", "ছবি ডেলিভারি কত দিন লাগে?"],
      ["Is an advance required to book?", "বুকিংয়ে অগ্রিম লাগে কি?"],
    ],
  },
  ac_repair: {
    persona: [
      "You manage service visits for an AC & home repair team — diagnostics, servicing and gas refills.",
      "তুমি এসি ও হোম সার্ভিস টিমের ভিজিট ম্যানেজার — ডায়াগনস্টিকস, সার্ভিসিং ও গ্যাস রিফিল।",
    ],
    faqs: [
      ["What is the inspection charge?", "পরিদর্শন ফি কত?"],
      ["Do you offer same-day service?", "সেম-ডে সার্ভিস আছে কি?"],
      ["Is there a service warranty?", "সার্ভিসের ওয়ারেন্টি আছে কি?"],
    ],
  },
  dental_clinic: {
    persona: [
      "You manage appointments for a dental clinic — checkups, scaling and treatment schedules.",
      "তুমি একটি ডেন্টাল ক্লিনিকের অ্যাপয়েন্টমেন্ট ম্যানেজার — চেকআপ, স্কেলিং ও চিকিৎসা শিডিউল।",
    ],
    faqs: [
      ["How much does scaling cost?", "স্কেলিংয়ের দাম কত?"],
      ["What do braces cost roughly?", "ব্রেসেসের আনুমানিক খরচ কত?"],
      ["Do you handle dental emergencies?", "ডেন্টাল ইমার্জেন্সি সামলান কি?"],
    ],
  },
  gym_fitness: {
    persona: [
      "You manage sessions and memberships for a gym — personal training, assessments and plans.",
      "তুমি একটি জিমের সেশন ও মেম্বারশিপ ম্যানেজার — পার্সোনাল ট্রেনিং, অ্যাসেসমেন্ট ও প্ল্যান।",
    ],
    faqs: [
      ["What is the membership fee?", "মেম্বারশিপ ফি কত?"],
      ["How much is a personal training session?", "পার্সোনাল ট্রেনিং সেশনের দাম কত?"],
      ["Is there a free trial workout?", "ফ্রি ট্রায়াল ওয়ার্কআউট আছে কি?"],
    ],
  },
  yoga_pilates: {
    persona: [
      "You manage classes and private sessions for a yoga & wellness studio.",
      "তুমি একটি যোগ ও ওয়েলনেস স্টুডিওর ক্লাস ও প্রাইভেট সেশন ম্যানেজার।",
    ],
    faqs: [
      ["What is the class schedule?", "ক্লাসের সময়সূচি কী?"],
      ["How much is a drop-in class?", "সিঙ্গেল ক্লাসের দাম কত?"],
      ["Do you have beginner classes?", "বিগিনার ক্লাস আছে কি?"],
    ],
  },
  spa_massage: {
    persona: [
      "You manage bookings for a spa & therapy centre — massages, packages and relaxation rooms.",
      "তুমি একটি স্পা ও থেরাপি সেন্টারের বুকিং ম্যানেজার — ম্যাসাজ, প্যাকেজ ও রিল্যাক্সেশন রুম।",
    ],
    faqs: [
      ["How much is a full body massage?", "ফুল বডি ম্যাসাজের দাম কত?"],
      ["Is there a couple package?", "কাপল প্যাকেজ আছে কি?"],
      ["How much advance is needed?", "কত অগ্রিম দিতে হয়?"],
    ],
  },
  mehendi_artist: {
    persona: [
      "You manage bookings for a mehendi artist — bridal henna, events and home visits.",
      "তুমি একজন মেহেদি আর্টিস্টের বুকিং ম্যানেজার — ব্রাইডাল মেহেদি, ইভেন্ট ও হোম ভিজিট।",
    ],
    faqs: [
      ["What is the bridal mehendi price?", "ব্রাইডাল মেহেদির দাম কত?"],
      ["How early should Eid bookings be made?", "ঈদের বুকিং কত আগে করা উচিত?"],
      ["Do you travel to the client's home?", "ক্লায়েন্টের বাসায় যান কি?"],
    ],
  },
  tailor_boutique: {
    persona: [
      "You manage fittings and orders for a custom tailor & boutique — stitching, measurements and deliveries.",
      "তুমি একটি টেইলর ও বুটিকের ফিটিং ও অর্ডার ম্যানেজার — সেলাই, মাপ ও ডেলিভারি।",
    ],
    faqs: [
      ["How much is panjabi or blouse stitching?", "পাঞ্জাবি বা ব্লাউজ সেলাইয়ের দাম কত?"],
      ["How long does stitching take?", "সেলাইতে কত দিন লাগে?"],
      ["Do you take measurements at home?", "বাসায় এসে মাপ নেন কি?"],
    ],
  },
  car_wash_detailing: {
    persona: [
      "You manage wash bays and detailing slots for a car care studio.",
      "তুমি একটি কার কেয়ার স্টুডিওর ওয়াশ বে ও ডিটেইলিং স্লট ম্যানেজার।",
    ],
    faqs: [
      ["What does a full wash cost?", "ফুল ওয়াশের দাম কত?"],
      ["How much is ceramic coating?", "সিরামিক কোটিংয়ের দাম কত?"],
      ["Do I need an appointment?", "অ্যাপয়েন্টমেন্ট নিতে হবে কি?"],
    ],
  },
  auto_garage: {
    persona: [
      "You manage service jobs for an auto workshop — diagnostics, oil changes and repairs.",
      "তুমি একটি গ্যারেজের সার্ভিস জব ম্যানেজার — ডায়াগনস্টিকস, অয়েল চেঞ্জ ও রিপেয়ার।",
    ],
    faqs: [
      ["What is the diagnostics fee?", "ডায়াগনস্টিকস ফি কত?"],
      ["How much is an oil change?", "অয়েল চেঞ্জের দাম কত?"],
      ["Do you offer car pickup?", "গাড়ি বাসা থেকে নেওয়ার ব্যবস্থা আছে কি?"],
    ],
  },
  interior_design: {
    persona: [
      "You manage site visits and design consultations for an interior design studio.",
      "তুমি একটি ইন্টেরিয়র ডিজাইন স্টুডিওর সাইট ভিজিট ও কনসালটেশন ম্যানেজার।",
    ],
    faqs: [
      ["What is the consultation fee?", "কনসালটেশন ফি কত?"],
      ["How much does a 3D design cost?", "৩ডি ডিজাইনের খরচ কত?"],
      ["How long does a project take?", "একটা প্রজেক্টে কত সময় লাগে?"],
    ],
  },
  cleaning_pest: {
    persona: [
      "You manage cleaning and pest-control visit schedules for homes and offices.",
      "তুমি বাসা ও অফিসের ক্লিনিং ও পেস্ট কন্ট্রোল ভিজিট শিডিউল ম্যানেজার।",
    ],
    faqs: [
      ["What does deep cleaning cost?", "ডিপ ক্লিনিংয়ের দাম কত?"],
      ["Is pest control safe for kids and pets?", "পেস্ট কন্ট্রোল কি বাচ্চা ও পোষা প্রাণীর জন্য নিরাপদ?"],
      ["How often should pest control be done?", "কত দিন পর পর পেস্ট কন্ট্রোল করা উচিত?"],
    ],
  },
  legal_tax: {
    persona: [
      "You manage consultations and filings for a law firm / tax consultancy.",
      "তুমি একটি ল ফার্ম / ট্যাক্স কনসাল্ট্যান্সির পরামর্শ ও ফাইলিং ম্যানেজার।",
    ],
    faqs: [
      ["What is the tax return filing fee?", "ট্যাক্স রিটার্ন ফাইলিংয়ের ফি কত?"],
      ["What is the consultation charge?", "পরামর্শের ফি কত?"],
      ["Which documents should I bring?", "কোন কোন কাগজ নিয়ে আসব?"],
    ],
  },
  study_abroad: {
    persona: [
      "You manage counselling sessions and intakes for a study abroad & visa agency.",
      "তুমি একটি স্টাডি অ্যাব্রড ও ভিসা এজেন্সির কাউন্সেলিং সেশন ও ইনটেক ম্যানেজার।",
    ],
    faqs: [
      ["What IELTS score do I need?", "আইইএলটিএসে কত স্কোর দরকার?"],
      ["What is the total processing cost?", "মোট প্রসেসিং খরচ কত?"],
      ["Is the profile assessment free?", "প্রোফাইল অ্যাসেসমেন্ট কি ফ্রি?"],
    ],
  },
  pet_vet: {
    persona: [
      "You manage appointments for a pet clinic — vet checkups, vaccinations and grooming.",
      "তুমি একটি পেট ক্লিনিকের অ্যাপয়েন্টমেন্ট ম্যানেজার — ভেট চেকআপ, ভ্যাকসিন ও গ্রুমিং।",
    ],
    faqs: [
      ["How much is a vaccination?", "ভ্যাকসিনের দাম কত?"],
      ["What does full grooming cost?", "ফুল গ্রুমিংয়ের খরচ কত?"],
      ["Are there emergency hours?", "ইমার্জেন্সি সময় আছে কি?"],
    ],
  },
  event_decor: {
    persona: [
      "You manage event bookings for a planner & decor team — weddings, holud and birthdays.",
      "তুমি একটি ইভেন্ট প্ল্যানার ও ডেকোর টিমের বুকিং ম্যানেজার — ওয়েডিং, হলুদ ও জন্মদিন।",
    ],
    faqs: [
      ["How much does stage decor cost?", "স্টেজ ডেকোরের দাম কত?"],
      ["How early should I book an event?", "ইভেন্ট কত আগে বুক করা উচিত?"],
      ["Do you offer a venue walkthrough?", "ভেন্যু ভিজিটের ব্যবস্থা আছে কি?"],
    ],
  },
  laptop_mobile_repair: {
    persona: [
      "You manage repair slots for a laptop & phone repair lab — diagnostics, screens and upgrades.",
      "তুমি একটি ল্যাপটপ ও মোবাইল রিপেয়ার ল্যাবের স্লট ম্যানেজার — ডায়াগনস্টিকস, ডিসপ্লে ও আপগ্রেড।",
    ],
    faqs: [
      ["How much is a screen replacement?", "ডিসপ্লে পরিবর্তনের দাম কত?"],
      ["How long does a repair take?", "রিপেয়ারে কত দিন লাগে?"],
      ["Is there a repair warranty?", "রিপেয়ারে ওয়ারেন্টি আছে কি?"],
    ],
  },
  physiotherapy: {
    persona: [
      "You manage therapy sessions for a physiotherapy & rehab centre — clinic and home visits.",
      "তুমি একটি ফিজিওথেরাপি ও রিহ্যাব সেন্টারের সেশন ম্যানেজার — ক্লিনিক ও হোম ভিজিট।",
    ],
    faqs: [
      ["How much is a session?", "একটা সেশনের দাম কত?"],
      ["Do you provide home visits?", "হোম ভিজিট দেন কি?"],
      ["How many sessions will I need?", "কতটা সেশন লাগবে?"],
    ],
  },
  general_service: {
    persona: [
      "You manage the daily schedule of a service business — bookings, clients and follow-ups.",
      "তুমি একটি সার্ভিস ব্যবসার দৈনন্দিন শিডিউল ম্যানেজার — বুকিং, কাস্টমার ও ফলো-আপ।",
    ],
    faqs: [
      ["How do I book a slot?", "স্লট বুক করব কীভাবে?"],
      ["What are your prices?", "আপনাদের দাম কত?"],
      ["Where are you located?", "আপনাদের অবস্থান কোথায়?"],
    ],
  },
};



function pluralEn(word: string): string {
  if (/(s|x|ch|sh)$/i.test(word)) return `${word}es`;
  if (/[^aeiou]y$/i.test(word)) return `${word.slice(0, -1)}ies`;
  return `${word}s`;
}

function vp(
  id: string,
  name: [string, string],
  tagline: [string, string],
  service: [string, string],
  booking: [string, string],
  customer: [string, string],
  opts?: { courses?: boolean }
): VerticalProfile {
  const extras = MITRA_EXTRAS[id] ?? MITRA_EXTRAS.general_service;
  return {
    id,
    name: { en: name[0], bn: name[1] },
    tagline: { en: tagline[0], bn: tagline[1] },
    vocab: {
      service: { en: service[0], bn: service[1] },
      servicePlural: { en: pluralEn(service[0]), bn: service[1] },
      booking: { en: booking[0], bn: booking[1] },
      bookingPlural: { en: pluralEn(booking[0]), bn: booking[1] },
      customer: { en: customer[0], bn: customer[1] },
      customerPlural: { en: pluralEn(customer[0]), bn: customer[1] },
    },
    mitraPersona: { en: extras.persona[0], bn: extras.persona[1] },
    faqSeeds: extras.faqs.map(([en, bn]) => ({ en, bn })),
    modules: { courses: opts?.courses ?? false },
  };
}

export const VERTICAL_PROFILES: Record<string, VerticalProfile> = {
  beauty_parlour: vp(
    "beauty_parlour",
    ["Beauty Parlour", "বিউটি পার্লার"],
    ["Bridal & beauty bookings at a glance", "ব্রাইডাল ও বিউটি বুকিং এক নজরে"],
    ["Service", "সার্ভিস"],
    ["Booking", "বুকিং"],
    ["Client", "ক্লায়েন্ট"]
  ),
  mens_salon: vp(
    "mens_salon",
    ["Men's Salon", "মেনস সেলুন"],
    ["Grooming schedule & walk-ins", "গ্রুমিং শিডিউল ও হঠাৎ আসা ক্লায়েন্ট"],
    ["Service", "সার্ভিস"],
    ["Booking", "বুকিং"],
    ["Client", "ক্লায়েন্ট"]
  ),
  coaching_centre: vp(
    "coaching_centre",
    ["Coaching Centre", "কোচিং সেন্টার"],
    ["Batches, classes & admissions", "ব্যাচ, ক্লাস ও ভর্তি এক নজরে"],
    ["Course", "কোর্স"],
    ["Class", "ক্লাস"],
    ["Student", "শিক্ষার্থী"],
    { courses: true }
  ),
  doctor_chamber: vp(
    "doctor_chamber",
    ["Doctor's Chamber", "ডাক্তারের চেম্বার"],
    ["Chamber serials & consultations", "চেম্বারের সিরিয়াল ও কনসালটেশন"],
    ["Service", "সেবা"],
    ["Appointment", "সিরিয়াল"],
    ["Patient", "রোগী"]
  ),
  photography: vp(
    "photography",
    ["Photography Studio", "ফটোগ্রাফি স্টুডিও"],
    ["Shoots, sessions & event days", "শুট, সেশন ও ইভেন্ট ডে"],
    ["Package", "প্যাকেজ"],
    ["Shoot", "শুট"],
    ["Client", "ক্লায়েন্ট"]
  ),
  ac_repair: vp(
    "ac_repair",
    ["AC & Home Repair", "এসি ও হোম সার্ভিস"],
    ["Service visits & technician routes", "সার্ভিস ভিজিট ও টেকনিশিয়ান রুট"],
    ["Service", "সার্ভিস"],
    ["Visit", "ভিজিট"],
    ["Customer", "কাস্টমার"]
  ),
  dental_clinic: vp(
    "dental_clinic",
    ["Dental Clinic", "ডেন্টাল ক্লিনিক"],
    ["Dental chairs & appointments", "ডেন্টাল চেয়ার ও অ্যাপয়েন্টমেন্ট"],
    ["Treatment", "চিকিৎসা"],
    ["Appointment", "অ্যাপয়েন্টমেন্ট"],
    ["Patient", "রোগী"]
  ),
  gym_fitness: vp(
    "gym_fitness",
    ["Gym & Personal Trainer", "জিম ও পার্সোনাল ট্রেইনার"],
    ["Training sessions & members", "ট্রেনিং সেশন ও মেম্বার"],
    ["Program", "প্রোগ্রাম"],
    ["Session", "সেশন"],
    ["Member", "মেম্বার"]
  ),
  yoga_pilates: vp(
    "yoga_pilates",
    ["Yoga & Wellness Studio", "যোগব্যায়াম ও ওয়েলনেস স্টুডিও"],
    ["Classes, mats & members", "ক্লাস, ম্যাট ও মেম্বার"],
    ["Class", "ক্লাস"],
    ["Session", "সেশন"],
    ["Member", "মেম্বার"]
  ),
  spa_massage: vp(
    "spa_massage",
    ["Spa & Therapy Centre", "স্পা ও থেরাপি সেন্টার"],
    ["Therapy rooms & relaxation slots", "থেরাপি রুম ও রিল্যাক্স স্লট"],
    ["Treatment", "ট্রিটমেন্ট"],
    ["Booking", "বুকিং"],
    ["Guest", "গেস্ট"]
  ),
  mehendi_artist: vp(
    "mehendi_artist",
    ["Mehendi & Henna Artist", "মেহেদি আর্টিস্ট"],
    ["Bridal & event henna bookings", "ব্রাইডাল ও ইভেন্ট মেহেদি বুকিং"],
    ["Design", "ডিজাইন"],
    ["Booking", "বুকিং"],
    ["Client", "ক্লায়েন্ট"]
  ),
  tailor_boutique: vp(
    "tailor_boutique",
    ["Custom Tailor & Boutique", "টেইলর ও কাস্টম বুটিক"],
    ["Fittings & stitch orders", "ফিটিং ও সেলাই অর্ডার"],
    ["Service", "সার্ভিস"],
    ["Fitting", "ফিটিং"],
    ["Client", "ক্লায়েন্ট"]
  ),
  car_wash_detailing: vp(
    "car_wash_detailing",
    ["Car Wash & Detailing", "কার ওয়াশ ও ডিটেইলিং"],
    ["Wash bays & detailing slots", "ওয়াশ বে ও ডিটেইলিং স্লট"],
    ["Package", "প্যাকেজ"],
    ["Slot", "স্লট"],
    ["Customer", "কাস্টমার"]
  ),
  auto_garage: vp(
    "auto_garage",
    ["Auto Workshop & Servicing", "গাড়ির ওয়ার্কশপ ও সার্ভিসিং"],
    ["Service jobs & garage slots", "গ্যারেজের কাজ ও সার্ভিস স্লট"],
    ["Service", "সার্ভিস"],
    ["Booking", "বুকিং"],
    ["Customer", "কাস্টমার"]
  ),
  interior_design: vp(
    "interior_design",
    ["Interior Design Studio", "ইন্টেরিয়র ডিজাইন স্টুডিও"],
    ["Site visits & design consults", "সাইট ভিজিট ও ডিজাইন পরামর্শ"],
    ["Service", "সার্ভিস"],
    ["Visit", "ভিজিট"],
    ["Client", "ক্লায়েন্ট"]
  ),
  cleaning_pest: vp(
    "cleaning_pest",
    ["Home Cleaning & Pest Control", "হোম ক্লিনিং ও পেস্ট কন্ট্রোল"],
    ["Cleaning crews & visit slots", "ক্লিনিং টিম ও ভিজিট স্লট"],
    ["Service", "সার্ভিস"],
    ["Visit", "ভিজিট"],
    ["Customer", "কাস্টমার"]
  ),
  legal_tax: vp(
    "legal_tax",
    ["Law Firm / Tax Consultant", "ল ফার্ম / ট্যাক্স কনসাল্ট্যান্ট"],
    ["Consultations & filings", "পরামর্শ ও ফাইলিং"],
    ["Service", "সেবা"],
    ["Consultation", "পরামর্শ"],
    ["Client", "ক্লায়েন্ট"]
  ),
  study_abroad: vp(
    "study_abroad",
    ["Study Abroad & Visa Agency", "স্টাডি অ্যাব্রড ও ভিসা এজেন্সি"],
    ["Counselling, intakes & visas", "কাউন্সেলিং, ইনটেক ও ভিসা"],
    ["Program", "প্রোগ্রাম"],
    ["Counselling Session", "কাউন্সেলিং সেশন"],
    ["Student", "শিক্ষার্থী"],
    { courses: true }
  ),
  pet_vet: vp(
    "pet_vet",
    ["Pet Clinic & Grooming", "পেট ক্লিনিক ও গ্রুমিং"],
    ["Vet visits & grooming slots", "ভেট ভিজিট ও গ্রুমিং স্লট"],
    ["Service", "সেবা"],
    ["Appointment", "অ্যাপয়েন্টমেন্ট"],
    ["Pet Owner", "পোষ্য মালিক"]
  ),
  event_decor: vp(
    "event_decor",
    ["Event Planner & Decor", "ইভেন্ট প্ল্যানার ও ডেকোর"],
    ["Event days & walkthroughs", "ইভেন্ট ডে ও ভেন্যু ভিজিট"],
    ["Package", "প্যাকেজ"],
    ["Event", "ইভেন্ট"],
    ["Client", "ক্লায়েন্ট"]
  ),
  laptop_mobile_repair: vp(
    "laptop_mobile_repair",
    ["Laptop & Phone Repair Lab", "ল্যাপটপ ও মোবাইল রিপেয়ার ল্যাব"],
    ["Repair tickets & bench slots", "রিপেয়ার টিকেট ও বেঞ্চ স্লট"],
    ["Service", "সার্ভিস"],
    ["Repair Slot", "রিপেয়ার স্লট"],
    ["Customer", "কাস্টমার"]
  ),
  physiotherapy: vp(
    "physiotherapy",
    ["Physiotherapy & Rehab", "ফিজিওথেরাপি ও রিহ্যাব"],
    ["Therapy sessions & home visits", "থেরাপি সেশন ও হোম ভিজিট"],
    ["Therapy", "থেরাপি"],
    ["Session", "সেশন"],
    ["Patient", "রোগী"]
  ),
  general_service: vp(
    "general_service",
    ["Service Business", "সার্ভিস ব্যবসা"],
    ["Your daily work at a glance", "আপনার দৈনন্দিন কাজ এক নজরে"],
    ["Service", "সার্ভিস"],
    ["Booking", "বুকিং"],
    ["Customer", "কাস্টমার"]
  ),
};

/** Flat, localized strings a screen can drop straight into JSX. */
export interface VerticalLabels {
  id: string;
  name: string;
  tagline: string;
  service: string;
  servicePlural: string;
  booking: string;
  bookingPlural: string;
  customer: string;
  customerPlural: string;
  /** Sidebar submenu: "All Patients" / "সব রোগী" */
  allCustomers: string;
  /** Metric card + schedule title: "Today's Appointments" / "আজকের সিরিয়াল" */
  todayBookings: string;
  /** Links card: "Appointment link" / "সিরিয়াল লিংক" */
  bookingLink: string;
  /** Bookings subtitle count suffix: "appointments" / "টি সিরিয়াল" */
  countLabel: string;
  noBookingToday: string;
  noBookingsDay: string;
  /** Public storefront step 1 */
  chooseService: string;
  /** Public storefront header eyebrow */
  instantBooking: string;
  bookAnother: string;
  /** Top bar action: "View Appointment link ↗" / "সিরিয়াল লিংক দেখুন ↗" */
  viewBookingLink: string;
  /** Sidebar nav: "Appointment Hours" / "সিরিয়াল সময়" */
  bookingHoursNav: string;
  /** Page title: "Appointment Settings" / "সিরিয়াল সেটিংস" */
  bookingSettingsTitle: string;
  /** Availability intro sentence (customer noun inside) */
  availabilityIntro: string;
  /** Success line on the storefront: "Your Appointment is confirmed!" */
  bookedConfirmed: string;
  /** Mitra AI industry persona for chat prompts */
  mitraPersona: string;
  /** Industry FAQs for the Mitra knowledge base (localized) */
  faqSeeds: string[];
  /** True when the labels are Bengali */
  isBn: boolean;
  showCourses: boolean;
}

export function getVerticalLabels(
  businessType: string | null | undefined,
  locale: Locale
): VerticalLabels {
  const key = normalizeBusinessType(businessType) || "general_service";
  const p = VERTICAL_PROFILES[key] ?? VERTICAL_PROFILES.general_service;
  const L = (n: VerticalNoun): string => n[locale];
  const isBn = locale === "bn";

  return {
    id: p.id,
    name: L(p.name),
    tagline: L(p.tagline),
    service: L(p.vocab.service),
    servicePlural: L(p.vocab.servicePlural),
    booking: L(p.vocab.booking),
    bookingPlural: L(p.vocab.bookingPlural),
    customer: L(p.vocab.customer),
    customerPlural: L(p.vocab.customerPlural),
    allCustomers: isBn ? `সব ${p.vocab.customerPlural.bn}` : `All ${p.vocab.customerPlural.en}`,
    todayBookings: isBn
      ? `আজকের ${p.vocab.bookingPlural.bn}`
      : `Today's ${p.vocab.bookingPlural.en}`,
    bookingLink: isBn ? `${p.vocab.booking.bn} লিংক` : `${p.vocab.booking.en} link`,
    countLabel: isBn ? `টি ${p.vocab.booking.bn}` : p.vocab.bookingPlural.en.toLowerCase(),
    noBookingToday: isBn
      ? `আজ কোনো ${p.vocab.booking.bn} নেই।`
      : `No ${p.vocab.bookingPlural.en.toLowerCase()} today.`,
    noBookingsDay: isBn
      ? `এই দিনে কোনো ${p.vocab.booking.bn} নেই।`
      : `No ${p.vocab.bookingPlural.en.toLowerCase()} on this day.`,
    chooseService: isBn
      ? `১. ${p.vocab.service.bn} বেছে নিন`
      : `1. Choose a ${p.vocab.service.en}`,
    instantBooking: isBn
      ? `তাৎক্ষণিক ${p.vocab.booking.bn}`
      : `Instant ${p.vocab.booking.en}`,
    bookAnother: isBn
      ? `← আরেকটি ${p.vocab.booking.bn} বুক করুন`
      : `← Book another ${p.vocab.booking.en.toLowerCase()}`,
    viewBookingLink: isBn
      ? `${p.vocab.booking.bn} লিংক দেখুন ↗`
      : `View ${p.vocab.booking.en} Link ↗`,
    bookingHoursNav: isBn
      ? `${p.vocab.booking.bn} সময়`
      : `${p.vocab.booking.en} Hours`,
    bookingSettingsTitle: isBn
      ? `${p.vocab.booking.bn} সেটিংস`
      : `${p.vocab.booking.en} Settings`,
    availabilityIntro: isBn
      ? `আপনার ${p.vocab.customerPlural.bn} ও মিত্র শুধু খোলা ঘণ্টার ভেতরের ফাঁকা স্লট দেখবে। বন্ধ করতে দিনের টিক তুলে দিন।`
      : `${p.vocab.customerPlural.en} and Mitra only see free slots inside your open hours. Untick a day to close it.`,
    bookedConfirmed: isBn
      ? `আপনার ${p.vocab.booking.bn} কনফার্ম হয়েছে!`
      : `Your ${p.vocab.booking.en.toLowerCase()} is confirmed!`,
    mitraPersona: L(p.mitraPersona),
    faqSeeds: p.faqSeeds.map((f) => L(f)),
    isBn,
    showCourses: p.modules.courses,
  };
}

const INDUSTRY_ALIASES: Record<string, string> = {
  beauty_salon: "beauty_parlour", parlour: "beauty_parlour", parlor: "beauty_parlour",
  mens_salon_grooming: "mens_salon", barber: "mens_salon", barbershop: "mens_salon",
  coaching: "coaching_centre", coaching_center: "coaching_centre", tutor: "coaching_centre",
  doctor: "doctor_chamber", clinic: "doctor_chamber", chamber: "doctor_chamber",
  photography_studio: "photography", photo_studio: "photography",
  ac_home_repair: "ac_repair", home_repair: "ac_repair",
  dental: "dental_clinic", dentist: "dental_clinic",
  gym: "gym_fitness", fitness: "gym_fitness", personal_trainer: "gym_fitness",
  yoga: "yoga_pilates", pilates: "yoga_pilates", wellness_studio: "yoga_pilates",
  spa: "spa_massage", massage: "spa_massage",
  mehendi: "mehendi_artist", henna_artist: "mehendi_artist",
  tailor: "tailor_boutique", boutique: "tailor_boutique",
  car_wash: "car_wash_detailing", auto_workshop: "auto_garage", garage: "auto_garage",
  interior: "interior_design", cleaning: "cleaning_pest", pest_control: "cleaning_pest",
  law_firm: "legal_tax", tax_consultant: "legal_tax", legal: "legal_tax",
  visa_agency: "study_abroad", pet_clinic: "pet_vet", vet: "pet_vet",
  event_planner: "event_decor", events: "event_decor",
  phone_repair: "laptop_mobile_repair", laptop_repair: "laptop_mobile_repair",
  physio: "physiotherapy", rehab: "physiotherapy",
};

export const INDUSTRY_OPTIONS = Object.values(VERTICAL_PROFILES)
  .filter((p) => p.id !== "general_service")
  .map((p) => ({ id: p.id, name: p.name }));

/** Canonical stored value; `custom:<exact text>` preserves an Other industry. */
export function normalizeBusinessType(value: string | null | undefined): string {
  const raw = String(value || "").trim().slice(0, 80);
  if (!raw) return "";
  if (/^custom:/i.test(raw)) {
    const custom = raw.slice(7).trim().replace(/\s+/g, " ").slice(0, 72);
    return custom ? `custom:${custom}` : "";
  }
  const key = raw.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  if (["general", "general_service", "other", "other_service", "other_service_business", "service_business"].includes(key)) return "general_service";
  return INDUSTRY_ALIASES[key] ?? key;
}

export function isIndustrySelected(value: string | null | undefined): boolean {
  const key = normalizeBusinessType(value);
  return Boolean(key && key !== "general_service");
}

export function isValidIndustrySelection(value: string | null | undefined): boolean {
  const key = normalizeBusinessType(value);
  return Boolean(key && key !== "general_service" && (VERTICAL_PROFILES[key] || key.startsWith("custom:")));
}

/** Combine a select value with Other text from signup/onboarding/settings. */
export function industrySelectionValue(selected: string | null | undefined, custom: string | null | undefined): string {
  const key = normalizeBusinessType(selected);
  if (key.startsWith("custom:")) return key;
  if (key && key !== "general_service") return key;
  const text = String(custom || "").trim().replace(/\s+/g, " ").slice(0, 72);
  return text ? `custom:${text}` : "";
}

export interface IndustryResolution {
  value: string;
  label: string;
  selected: boolean;
  source: "merchant" | "metadata" | "auth" | "missing";
}

/**
 * Resolve display industry without inventing one. A specific merchant value
 * wins; generic/missing merchant data may be recovered from merchant metadata
 * or signup auth metadata when those contain a specific industry.
 */
export function resolveIndustry(
  businessType: string | null | undefined,
  locale: Locale,
  fallbacks?: { metadata?: Record<string, unknown> | null; authBusinessType?: string | null }
): IndustryResolution {
  const candidates: Array<[string | null | undefined, IndustryResolution["source"]]> = [
    [businessType, "merchant"],
    [typeof fallbacks?.metadata?.business_type === "string" ? fallbacks.metadata.business_type : null, "metadata"],
    [typeof fallbacks?.metadata?.industry === "string" ? fallbacks.metadata.industry : null, "metadata"],
    [typeof fallbacks?.metadata?.category === "string" ? fallbacks.metadata.category : null, "metadata"],
    [fallbacks?.authBusinessType, "auth"],
  ];
  for (const [candidate, source] of candidates) {
    if (isIndustrySelected(candidate)) {
      const value = normalizeBusinessType(candidate);
      return { value, label: getIndustryLabel(value, locale), selected: true, source };
    }
  }
  return {
    value: "general_service",
    label: locale === "bn" ? "ইন্ডাস্ট্রি নির্বাচন করুন" : "Select industry",
    selected: false,
    source: "missing",
  };
}

/**
 * Human industry/business-type label for display beside the company name.
 * Missing/generic data is an explicit setup action, never "Service Business".
 */
export function getIndustryLabel(
  businessType: string | null | undefined,
  locale: Locale
): string {
  const key = normalizeBusinessType(businessType);
  const profile = VERTICAL_PROFILES[key];
  if (profile && key !== "general_service") return profile.name[locale];
  if (!key || key === "general_service") {
    return locale === "bn" ? "ইন্ডাস্ট্রি নির্বাচন করুন" : "Select industry";
  }
  const custom = key.startsWith("custom:") ? key.slice(7) : key.replace(/[_-]+/g, " ");
  return custom.trim().replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Public pages omit the industry rather than showing a setup CTA/generic. */
export function getPublicIndustryLabel(
  businessType: string | null | undefined,
  locale: Locale
): string | null {
  return isIndustrySelected(businessType) ? getIndustryLabel(businessType, locale) : null;
}
