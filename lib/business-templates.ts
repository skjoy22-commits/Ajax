export interface BusinessTemplate {
  id: string;
  category: string;
  name: { en: string; bn: string };
  desc: { en: string; bn: string };
  services: Array<{
    name: { en: string; bn: string };
    price_mode: "fixed" | "range" | "free";
    price_min: number;
    price_max?: number;
    duration_min: number;
  }>;
  booking_hours?: {
    start: string;
    end: string;
    weekdays: number[]; // 0=Sun..6=Sat
  };
  rules?: {
    advance_percent: number;
    cancel_policy: string;
  };
}

export const BUSINESS_TEMPLATES: BusinessTemplate[] = [
  {
    id: "beauty_parlour",
    category: "beauty",
    name: { en: "Beauty Parlour", bn: "বিউটি পার্লার" },
    desc: {
      en: "Bridal and party makeup, facials, hair, bookings by the hour.",
      bn: "ব্রাইডাল ও পার্টি মেকআপ, ফেসিয়াল, হেয়ার কেয়ার ও ঘণ্টাভিত্তিক বুকিং।",
    },
    services: [
      {
        name: { en: "Bridal Makeup", bn: "ব্রাইডাল মেকআপ" },
        price_mode: "range",
        price_min: 15000,
        price_max: 25000,
        duration_min: 180,
      },
      {
        name: { en: "Party Makeup", bn: "পার্টি মেকআপ" },
        price_mode: "range",
        price_min: 3000,
        price_max: 6000,
        duration_min: 90,
      },
      {
        name: { en: "Makeup Trial", bn: "মেকআপ ট্রায়াল" },
        price_mode: "fixed",
        price_min: 2000,
        duration_min: 60,
      },
      {
        name: { en: "Gold Facial", bn: "গোল্ড ফেসিয়াল" },
        price_mode: "fixed",
        price_min: 2500,
        duration_min: 60,
      },
      {
        name: { en: "Hair Cut & Styling", bn: "হেয়ার কাট ও স্টাইলিং" },
        price_mode: "fixed",
        price_min: 800,
        duration_min: 45,
      },
    ],
    rules: {
      advance_percent: 20,
      cancel_policy: "Cancel 48 hours ahead for full advance refund.",
    },
  },
  {
    id: "mens_salon",
    category: "beauty",
    name: { en: "Men's Salon", bn: "মেনস সেলুন" },
    desc: {
      en: "Haircuts, beard grooming, facials and groom packages.",
      bn: "চুল কাটা, দাড়ি ট্রিম ও গ্রুমিং, ফেসিয়াল এবং গ্রুম প্যাকেজ।",
    },
    services: [
      {
        name: { en: "Haircut & Wash", bn: "চুল কাটা ও ওয়াশ" },
        price_mode: "fixed",
        price_min: 300,
        duration_min: 30,
      },
      {
        name: { en: "Beard Styling", bn: "দাড়ি স্টাইলিং" },
        price_mode: "fixed",
        price_min: 200,
        duration_min: 20,
      },
      {
        name: { en: "Groom Package", bn: "গ্রুম স্পেশাল প্যাকেজ" },
        price_mode: "range",
        price_min: 3500,
        price_max: 7000,
        duration_min: 120,
      },
    ],
  },
  {
    id: "coaching_centre",
    category: "education",
    name: { en: "Coaching Centre / Tutor", bn: "কোচিং সেন্টার / টিউটর" },
    desc: {
      en: "Courses, batches, admission counselling and trial classes.",
      bn: "কোর্স ও ব্যাচ, ভর্তি কাউন্সেলিং এবং ফ্রি ট্রায়াল ক্লাস।",
    },
    services: [
      {
        name: { en: "Free Trial Class", bn: "ফ্রি ট্রায়াল ক্লাস" },
        price_mode: "free",
        price_min: 0,
        duration_min: 45,
      },
      {
        name: { en: "Monthly Batch Enrollment", bn: "মাসিক ব্যাচ ভর্তি" },
        price_mode: "fixed",
        price_min: 3000,
        duration_min: 60,
      },
      {
        name: { en: "1-on-1 Academic Consultation", bn: "ওয়ান-অন-ওয়ান পরামর্শ" },
        price_mode: "fixed",
        price_min: 1000,
        duration_min: 45,
      },
    ],
  },
  {
    id: "doctor_chamber",
    category: "health",
    name: { en: "Doctor's Chamber / Clinic", bn: "ডাক্তারের চেম্বার / ক্লিনিক" },
    desc: {
      en: "Appointments by slot, serials, consultation and follow-ups.",
      bn: "সিরিয়াল ভিত্তিক অ্যাপয়েন্টমেন্ট, কনসাল্টেশন ও ফলো-আপ ভিজিট।",
    },
    services: [
      {
        name: { en: "New Patient Consultation", bn: "নতুন রোগী কনসাল্টেশন" },
        price_mode: "fixed",
        price_min: 1000,
        duration_min: 20,
      },
      {
        name: { en: "Follow-up Visit", bn: "ফলো-আপ ভিজিট" },
        price_mode: "fixed",
        price_min: 500,
        duration_min: 15,
      },
      {
        name: { en: "Online Video Consultation", bn: "অনলাইন ভিডিও কনসাল্টেশন" },
        price_mode: "fixed",
        price_min: 800,
        duration_min: 20,
      },
    ],
  },
  {
    id: "photography",
    category: "events",
    name: { en: "Photography Studio", bn: "ফটোগ্রাফি স্টুডিও" },
    desc: {
      en: "Wedding, portrait, and event photography bookings.",
      bn: "ওয়েডিং, পোর্ট্রেট এবং ইভেন্ট ফটোগ্রাফি বুকিং।",
    },
    services: [
      {
        name: { en: "Wedding Day Coverage", bn: "ওয়েডিং ফুল ডে কাভারেজ" },
        price_mode: "range",
        price_min: 20000,
        price_max: 50000,
        duration_min: 360,
      },
      {
        name: { en: "Studio Portrait Session", bn: "স্টুডিও পোর্ট্রেট সেশন" },
        price_mode: "fixed",
        price_min: 3500,
        duration_min: 60,
      },
      {
        name: { en: "Product Shoot (per hour)", bn: "প্রোডাক্ট শুট (প্রতি ঘণ্টা)" },
        price_mode: "fixed",
        price_min: 2500,
        duration_min: 60,
      },
    ],
  },
  {
    id: "ac_repair",
    category: "home",
    name: { en: "AC & Home Repair", bn: "এসি ও হোম সার্ভিস" },
    desc: {
      en: "Home servicing, electrical and appliance diagnosis visit.",
      bn: "হোম সার্ভিসিং, ইলেকট্রিক্যাল ও হোম অ্যাপ্লায়েন্স চেক।",
    },
    services: [
      {
        name: { en: "AC Master Servicing", bn: "এসি মাস্টার সার্ভিসিং" },
        price_mode: "fixed",
        price_min: 1500,
        duration_min: 90,
      },
      {
        name: { en: "Inspection & Diagnostic Visit", bn: "পরিদর্শন ও চেকআপ ফি" },
        price_mode: "fixed",
        price_min: 500,
        duration_min: 30,
      },
      {
        name: { en: "Gas Refill & Leak Fix", bn: "গ্যাস রিফিল ও লিকেজ ঠিক" },
        price_mode: "range",
        price_min: 2500,
        price_max: 4500,
        duration_min: 60,
      },
    ],
  },
  {
    id: "dental_clinic",
    category: "health",
    name: { en: "Dental Clinic", bn: "ডেন্টাল ক্লিনিক" },
    desc: {
      en: "Scaling, root canal, orthodontics and dental checkups.",
      bn: "স্কেলিং, রুট ক্যানেল, ব্রেসেস ও ডেন্টাল চেকআপ।",
    },
    services: [
      { name: { en: "Dental Checkup & X-Ray", bn: "ডেন্টাল চেকআপ ও এক্স-রে" }, price_mode: "fixed", price_min: 800, duration_min: 20 },
      { name: { en: "Scaling & Polishing", bn: "স্কেলিং ও পলিশিং" }, price_mode: "fixed", price_min: 2000, duration_min: 45 },
      { name: { en: "Root Canal Consultation", bn: "রুট ক্যানেল পরামর্শ" }, price_mode: "range", price_min: 5000, price_max: 12000, duration_min: 60 },
    ],
    rules: { advance_percent: 20, cancel_policy: "Reschedule at least 12 hours before appointment." },
  },
  {
    id: "gym_fitness",
    category: "fitness",
    name: { en: "Gym & Personal Trainer", bn: "জিম ও পার্সোনাল ট্রেইনার" },
    desc: {
      en: "Trial workouts, body assessment and 1-on-1 personal training.",
      bn: "ট্রায়াল ওয়ার্কআউট, বডি অ্যাসেসমেন্ট ও পার্সোনাল ট্রেইনিং।",
    },
    services: [
      { name: { en: "Free Trial & Body Scan", bn: "ফ্রি ট্রায়াল ও বডি চেক" }, price_mode: "free", price_min: 0, duration_min: 45 },
      { name: { en: "1-on-1 Personal Training", bn: "পার্সোনাল ট্রেইনিং সেশন" }, price_mode: "fixed", price_min: 1200, duration_min: 60 },
      { name: { en: "Monthly Diet & Workout Plan", bn: "মাসিক ডায়েট ও ওয়ার্কআউট প্ল্যান" }, price_mode: "fixed", price_min: 3500, duration_min: 45 },
    ],
  },
  {
    id: "yoga_pilates",
    category: "fitness",
    name: { en: "Yoga & Wellness Studio", bn: "যোগব্যায়াম ও ওয়েলনেস স্টুডিও" },
    desc: {
      en: "Group yoga, meditation, postnatal recovery and private sessions.",
      bn: "গ্রুপ ইয়োগা, মেডিটেশন ও প্রাইভেট ওয়েলনেস সেশন।",
    },
    services: [
      { name: { en: "Drop-in Yoga Class", bn: "সিঙ্গেল ইয়োগা ক্লাস" }, price_mode: "fixed", price_min: 700, duration_min: 60 },
      { name: { en: "Private Therapy Yoga", bn: "প্রাইভেট থেরাপি ইয়োগা" }, price_mode: "fixed", price_min: 2000, duration_min: 60 },
    ],
  },
  {
    id: "spa_massage",
    category: "beauty",
    name: { en: "Spa & Therapy Centre", bn: "স্পা ও থেরাপি সেন্টার" },
    desc: {
      en: "Aromatherapy, deep tissue massage, body scrub and relaxation.",
      bn: "অ্যারোমাথেরাপি, বডি ম্যাসাজ, স্ক্রাব ও রিল্যাক্সেশন।",
    },
    services: [
      { name: { en: "Swedish Relaxation Massage", bn: "সুইডিশ রিল্যাক্সেশন ম্যাসাজ" }, price_mode: "fixed", price_min: 3000, duration_min: 60 },
      { name: { en: "Deep Tissue Therapy", bn: "ডিপ টিস্যু থেরাপি" }, price_mode: "fixed", price_min: 3800, duration_min: 75 },
      { name: { en: "Couple Spa Package", bn: "কাপল স্পা প্যাকেজ" }, price_mode: "fixed", price_min: 6500, duration_min: 90 },
    ],
    rules: { advance_percent: 30, cancel_policy: "24 hours notice required for refund." },
  },
  {
    id: "mehendi_artist",
    category: "beauty",
    name: { en: "Mehendi & Henna Artist", bn: "মেহেদি আর্টিস্ট" },
    desc: {
      en: "Bridal henna, eid/event bookings and home-visit slots.",
      bn: "ব্রাইডাল মেহেদি, ঈদ ও ইভেন্ট হোম-ভিজিট বুকিং।",
    },
    services: [
      { name: { en: "Bridal Full Hand & Feet", bn: "ব্রাইডাল ফুল হাত ও পা" }, price_mode: "range", price_min: 5000, price_max: 12000, duration_min: 180 },
      { name: { en: "Party Mehendi (Per Hand)", bn: "পার্টি মেহেদি (প্রতি হাত)" }, price_mode: "fixed", price_min: 600, duration_min: 30 },
    ],
    rules: { advance_percent: 25, cancel_policy: "Advance non-refundable within 48h of event." },
  },
  {
    id: "tailor_boutique",
    category: "beauty",
    name: { en: "Custom Tailor & Boutique", bn: "টেইলর ও কাস্টম বুটিক" },
    desc: {
      en: "Bridal blouse, panjabi, suit measurements and fitting slots.",
      bn: "ব্লাউজ, পাঞ্জাবি, স্যুট মাপ ও ফিটিং অ্যাপয়েন্টমেন্ট।",
    },
    services: [
      { name: { en: "Measurement & Design Consult", bn: "মাপ ও ডিজাইন কনসাল্টেশন" }, price_mode: "free", price_min: 0, duration_min: 30 },
      { name: { en: "Bespoke Suit Stitching", bn: "বিস্পোক স্যুট স্টিচিং" }, price_mode: "range", price_min: 4500, price_max: 9000, duration_min: 45 },
      { name: { en: "Bridal Lehenga Fitting", bn: "ব্রাইডাল লেহেঙ্গা ফিটিং" }, price_mode: "fixed", price_min: 1500, duration_min: 45 },
    ],
  },
  {
    id: "car_wash_detailing",
    category: "auto",
    name: { en: "Car Wash & Detailing", bn: "কার ওয়াশ ও ডিটেইলিং" },
    desc: {
      en: "Ceramic coating, interior deep clean and express wash.",
      bn: "সিরামিক কোটিং, ইন্টেরিয়র ক্লিন ও এক্সপ্রেস কার ওয়াশ।",
    },
    services: [
      { name: { en: "Express Foam Wash", bn: "এক্সপ্রেস ফোম ওয়াশ" }, price_mode: "fixed", price_min: 600, duration_min: 45 },
      { name: { en: "Full Interior Detailing", bn: "ফুল ইন্টেরিয়র ডিটেইলিং" }, price_mode: "fixed", price_min: 3500, duration_min: 150 },
      { name: { en: "Ceramic Coating Inspection", bn: "সিরামিক কোটিং চেক" }, price_mode: "range", price_min: 12000, price_max: 25000, duration_min: 240 },
    ],
  },
  {
    id: "auto_garage",
    category: "auto",
    name: { en: "Auto Workshop & Servicing", bn: "গাড়ির ওয়ার্কশপ ও সার্ভিসিং" },
    desc: {
      en: "Engine diagnostics, oil change, brake check and AC service.",
      bn: "ইঞ্জিন ডায়াগনস্টিকস, অয়েল চেঞ্জ ও ব্রেক সার্ভিসিং।",
    },
    services: [
      { name: { en: "Computerized Car Diagnostics", bn: "কম্পিউটারাইজড কার চেকআপ" }, price_mode: "fixed", price_min: 1200, duration_min: 45 },
      { name: { en: "Periodic Oil & Filter Change", bn: "অয়েল ও ফিল্টার চেঞ্জ" }, price_mode: "fixed", price_min: 1500, duration_min: 60 },
    ],
  },
  {
    id: "interior_design",
    category: "home",
    name: { en: "Interior Design Studio", bn: "ইন্টেরিয়র ডিজাইন স্টুডিও" },
    desc: {
      en: "Site visits, 3D concept consultations and renovation planning.",
      bn: "সাইট ভিজিট, ৩ডি ডিজাইন কনসাল্টেশন ও রিনোভেশন প্ল্যান।",
    },
    services: [
      { name: { en: "Site Measurement Visit", bn: "সাইট ভিজিট ও মাপ" }, price_mode: "fixed", price_min: 2000, duration_min: 90 },
      { name: { en: "Online Concept Consultation", bn: "অনলাইন ডিজাইন পরামর্শ" }, price_mode: "fixed", price_min: 1000, duration_min: 45 },
    ],
  },
  {
    id: "cleaning_pest",
    category: "home",
    name: { en: "Home Cleaning & Pest Control", bn: "হোম ক্লিনিং ও পেস্ট কন্ট্রোল" },
    desc: {
      en: "Deep home cleaning, sofa wash and cockroach/termite control.",
      bn: "ডিপ হোম ক্লিনিং, সোফা ওয়াশ ও পেস্ট কন্ট্রোল।",
    },
    services: [
      { name: { en: "2BHK Deep Cleaning", bn: "২-বেডরুম ডিপ ক্লিনিং" }, price_mode: "fixed", price_min: 4500, duration_min: 240 },
      { name: { en: "Sofa & Carpet Shampoo", bn: "সোফা ও কার্পেট ওয়াশ" }, price_mode: "fixed", price_min: 1800, duration_min: 90 },
      { name: { en: "Full Home Pest Control", bn: "সম্পূর্ণ বাসা পেস্ট কন্ট্রোল" }, price_mode: "fixed", price_min: 2500, duration_min: 90 },
    ],
  },
  {
    id: "legal_tax",
    category: "professional",
    name: { en: "Law Firm / Tax Consultant", bn: "ল ফার্ম / ট্যাক্স কনসাল্ট্যান্ট" },
    desc: {
      en: "Income tax return, RJSC company registration and legal advice.",
      bn: "আয়কর রিটার্ন, কোম্পানি রেজিস্ট্রেশন ও আইনি পরামর্শ।",
    },
    services: [
      { name: { en: "30-Min Legal Consultation", bn: "৩০ মিনিট আইনি পরামর্শ" }, price_mode: "fixed", price_min: 1500, duration_min: 30 },
      { name: { en: "Individual Tax Return Filing", bn: "ব্যক্তিগত ট্যাক্স রিটার্ন" }, price_mode: "fixed", price_min: 3000, duration_min: 45 },
      { name: { en: "Company / Trade License Setup", bn: "কোম্পানি ও ট্রেড লাইসেন্স" }, price_mode: "range", price_min: 10000, price_max: 25000, duration_min: 60 },
    ],
  },
  {
    id: "study_abroad",
    category: "education",
    name: { en: "Study Abroad & Visa Agency", bn: "স্টাডি অ্যাব্রড ও ভিসা এজেন্সি" },
    desc: {
      en: "University admission counselling, IELTS prep and visa mock.",
      bn: "বিদেশে উচ্চশিক্ষা কাউন্সেলিং, আইইএলটিএস ও ভিসা মক ইন্টারভিউ।",
    },
    services: [
      { name: { en: "Free Profile Assessment", bn: "ফ্রি প্রোফাইল অ্যাসেসমেন্ট" }, price_mode: "free", price_min: 0, duration_min: 30 },
      { name: { en: "Visa Mock Interview", bn: "ভিসা মক ইন্টারভিউ" }, price_mode: "fixed", price_min: 1500, duration_min: 45 },
    ],
  },
  {
    id: "pet_vet",
    category: "health",
    name: { en: "Pet Clinic & Grooming", bn: "পেট ক্লিনিক ও গ্রুমিং" },
    desc: {
      en: "Vet checkup, vaccination, cat/dog bath and grooming.",
      bn: "ভেট চেকআপ, ভ্যাকসিন ও ক্যাট/ডগ গ্রুমিং।",
    },
    services: [
      { name: { en: "Vet Checkup & Vaccination", bn: "ভেট চেকআপ ও ভ্যাকসিন" }, price_mode: "fixed", price_min: 800, duration_min: 20 },
      { name: { en: "Full Pet Grooming & Bath", bn: "পেট ফুল গ্রুমিং ও বাথ" }, price_mode: "fixed", price_min: 1500, duration_min: 60 },
    ],
  },
  {
    id: "event_decor",
    category: "events",
    name: { en: "Event Planner & Decor", bn: "ইভেন্ট প্ল্যানার ও ডেকোর" },
    desc: {
      en: "Holud, wedding stage, birthday decor and venue walkthroughs.",
      bn: "হলুদ, ওয়েডিং স্টেজ, জন্মদিন ডেকোর ও ভেন্যু ভিজিট।",
    },
    services: [
      { name: { en: "Event Budget & Theme Consult", bn: "ইভেন্ট বাজেট ও থিম পরামর্শ" }, price_mode: "free", price_min: 0, duration_min: 45 },
      { name: { en: "Venue Walkthrough", bn: "ভেন্যু পরিদর্শন" }, price_mode: "fixed", price_min: 1500, duration_min: 60 },
    ],
  },
  {
    id: "laptop_mobile_repair",
    category: "home",
    name: { en: "Laptop & Phone Repair Lab", bn: "ল্যাপটপ ও মোবাইল রিপেয়ার ল্যাব" },
    desc: {
      en: "Screen replacement, motherboard diagnostics and SSD upgrade.",
      bn: "ডিসপ্লে পরিবর্তন, মাদারবোর্ড চেক ও এসএসডি আপগ্রেড।",
    },
    services: [
      { name: { en: "Hardware Diagnostic Check", bn: "হার্ডওয়্যার ডায়াগনস্টিক চেক" }, price_mode: "fixed", price_min: 300, duration_min: 30 },
      { name: { en: "Laptop Deep Clean & Thermal Paste", bn: "ল্যাপটপ ক্লিনিং ও থার্মাল পেস্ট" }, price_mode: "fixed", price_min: 1200, duration_min: 60 },
    ],
  },
  {
    id: "physiotherapy",
    category: "health",
    name: { en: "Physiotherapy & Rehab", bn: "ফিজিওথেরাপি ও রিহ্যাব" },
    desc: {
      en: "Back pain therapy, sports injury rehab and home physiotherapy.",
      bn: "ব্যাক পেইন থেরাপি, স্পোর্টস ইনজুরি ও হোম ফিজিওথেরাপি।",
    },
    services: [
      { name: { en: "Pain Assessment & First Session", bn: "পেইন অ্যাসেসমেন্ট ও প্রথম সেশন" }, price_mode: "fixed", price_min: 1200, duration_min: 45 },
      { name: { en: "Home Visit Physiotherapy", bn: "হোম ভিজিট ফিজিওথেরাপি" }, price_mode: "fixed", price_min: 2000, duration_min: 60 },
    ],
  },
];
