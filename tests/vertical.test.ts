import { describe, it, expect } from "vitest";
import { BUSINESS_TEMPLATES } from "@/lib/business-templates";
import { INDUSTRY_OPTIONS, VERTICAL_PROFILES, getIndustryLabel, getPublicIndustryLabel, getVerticalLabels, industrySelectionValue, isValidIndustrySelection, normalizeBusinessType, resolveIndustry } from "@/lib/vertical";

describe("Vertical Profiles (industry-aware workspace)", () => {
  it("covers every business template + the general fallback", () => {
    for (const tpl of BUSINESS_TEMPLATES) {
      expect(VERTICAL_PROFILES[tpl.id], `missing profile for ${tpl.id}`).toBeTruthy();
    }
    expect(VERTICAL_PROFILES.general_service).toBeTruthy();
  });

  it("has bilingual (bn/en) vocab + tagline for all profiles", () => {
    for (const p of Object.values(VERTICAL_PROFILES)) {
      const keys = [
        "service",
        "servicePlural",
        "booking",
        "bookingPlural",
        "customer",
        "customerPlural",
      ] as const;
      for (const key of keys) {
        expect(p.vocab[key].en.length, `${p.id}.vocab.${key}.en`).toBeGreaterThan(0);
        expect(p.vocab[key].bn.length, `${p.id}.vocab.${key}.bn`).toBeGreaterThan(0);
      }
      expect(p.tagline.en.length, `${p.id}.tagline.en`).toBeGreaterThan(0);
      expect(p.tagline.bn.length, `${p.id}.tagline.bn`).toBeGreaterThan(0);
    }
  });

  it("en profiles pluralize booking/customer nouns correctly", () => {
    expect(VERTICAL_PROFILES.coaching_centre.vocab.bookingPlural.en).toBe("Classes");
    expect(VERTICAL_PROFILES.doctor_chamber.vocab.bookingPlural.en).toBe("Appointments");
    expect(VERTICAL_PROFILES.gym_fitness.vocab.customerPlural.en).toBe("Members");
    expect(VERTICAL_PROFILES.doctor_chamber.vocab.customerPlural.en).toBe("Patients");
  });

  it("education verticals get the Courses module, others do not", () => {
    expect(VERTICAL_PROFILES.coaching_centre.modules.courses).toBe(true);
    expect(VERTICAL_PROFILES.study_abroad.modules.courses).toBe(true);
    expect(VERTICAL_PROFILES.beauty_parlour.modules.courses).toBe(false);
    expect(VERTICAL_PROFILES.doctor_chamber.modules.courses).toBe(false);
    expect(VERTICAL_PROFILES.general_service.modules.courses).toBe(false);
  });

  it("localizes labels per industry and language", () => {
    const en = getVerticalLabels("doctor_chamber", "en");
    expect(en.bookingPlural).toBe("Appointments");
    expect(en.customer).toBe("Patient");
    expect(en.todayBookings).toBe("Today's Appointments");
    expect(en.allCustomers).toBe("All Patients");

    const bn = getVerticalLabels("doctor_chamber", "bn");
    expect(bn.customer).toBe("রোগী");
    expect(bn.todayBookings).toBe("আজকের সিরিয়াল");
    expect(bn.allCustomers).toBe("সব রোগী");
  });

  it("falls back to general_service for unknown types", () => {
    const labels = getVerticalLabels("mystery_vertical", "en");
    expect(labels.id).toBe("general_service");
    expect(labels.booking).toBe("Booking");
    expect(labels.showCourses).toBe(false);

    const empty = getVerticalLabels(null, "en");
    expect(empty.id).toBe("general_service");
  });

  it("coaching sees Classes/Students, parlour sees Bookings/Clients", () => {
    const coaching = getVerticalLabels("coaching_centre", "en");
    expect(coaching.bookingPlural).toBe("Classes");
    expect(coaching.customerPlural).toBe("Students");
    expect(coaching.showCourses).toBe(true);

    const parlour = getVerticalLabels("beauty_parlour", "en");
    expect(parlour.bookingPlural).toBe("Bookings");
    expect(parlour.customerPlural).toBe("Clients");
    expect(parlour.showCourses).toBe(false);
  });

  it("gives every industry a Mitra persona + ≥3 FAQ knowledge seeds", () => {
    for (const p of Object.values(VERTICAL_PROFILES)) {
      expect(p.mitraPersona.en.length, `${p.id}.mitraPersona.en`).toBeGreaterThan(10);
      expect(p.mitraPersona.bn.length, `${p.id}.mitraPersona.bn`).toBeGreaterThan(10);
      expect(p.faqSeeds.length, `${p.id}.faqSeeds`).toBeGreaterThanOrEqual(3);
      for (const f of p.faqSeeds) {
        expect(f.en.length).toBeGreaterThan(0);
        expect(f.bn.length).toBeGreaterThan(0);
      }
    }
  });

  it("exposes localized Mitra strings + new label fields", () => {
    const doctorEn = getVerticalLabels("doctor_chamber", "en");
    expect(doctorEn.mitraPersona).toContain("chamber");
    expect(doctorEn.faqSeeds.some((q) => q.toLowerCase().includes("serial"))).toBe(true);
    expect(doctorEn.viewBookingLink).toBe("View Appointment Link ↗");
    expect(doctorEn.bookedConfirmed).toBe("Your appointment is confirmed!");
    expect(doctorEn.isBn).toBe(false);

    const doctorBn = getVerticalLabels("doctor_chamber", "bn");
    expect(doctorBn.isBn).toBe(true);
    expect(doctorBn.bookedConfirmed).toBe("আপনার সিরিয়াল কনফার্ম হয়েছে!");
    expect(doctorBn.viewBookingLink).toBe("সিরিয়াল লিংক দেখুন ↗");
  });

  it("makes the availability page industry-aware", () => {
    const doctor = getVerticalLabels("doctor_chamber", "en");
    expect(doctor.bookingHoursNav).toBe("Appointment Hours");
    expect(doctor.bookingSettingsTitle).toBe("Appointment Settings");
    expect(doctor.availabilityIntro).toContain("Patients");

    const gym = getVerticalLabels("gym_fitness", "en");
    expect(gym.bookingHoursNav).toBe("Session Hours");
    expect(gym.bookingSettingsTitle).toBe("Session Settings");
    expect(gym.availabilityIntro).toContain("Members");

    const doctorBn = getVerticalLabels("doctor_chamber", "bn");
    expect(doctorBn.bookingHoursNav).toBe("সিরিয়াল সময়");
    expect(doctorBn.bookingSettingsTitle).toBe("সিরিয়াল সেটিংস");
    expect(doctorBn.availabilityIntro).toContain("রোগী");
  });

  it("shows a human industry label beside the company name", () => {
    expect(getIndustryLabel("beauty_parlour", "bn")).toBe("বিউটি পার্লার");
    expect(getIndustryLabel("doctor_chamber", "en")).toBe("Doctor's Chamber");
    expect(getIndustryLabel("general_service", "bn")).toBe("ইন্ডাস্ট্রি নির্বাচন করুন");
    expect(getIndustryLabel(null, "en")).toBe("Select industry");
    expect(getIndustryLabel("custom_home_service", "en")).toBe("Custom Home Service");
    expect(getIndustryLabel("custom:হোম টিউশন সার্ভিস", "bn")).toBe("হোম টিউশন সার্ভিস");
    expect(getPublicIndustryLabel("general_service", "bn")).toBeNull();
  });
});

describe("Industry selection integrity", () => {
  it("exposes every signup template as a selectable industry", () => {
    expect(INDUSTRY_OPTIONS.map((o) => o.id)).toEqual(BUSINESS_TEMPLATES.map((t) => t.id));
    for (const option of INDUSTRY_OPTIONS) {
      expect(option.name.bn.length).toBeGreaterThan(0);
      expect(option.name.en.length).toBeGreaterThan(0);
      expect(isValidIndustrySelection(option.id)).toBe(true);
    }
  });

  it("normalizes legacy aliases but rejects generic/missing selections", () => {
    expect(normalizeBusinessType("Beauty Salon")).toBe("beauty_parlour");
    expect(normalizeBusinessType("coaching-center")).toBe("coaching_centre");
    expect(normalizeBusinessType("Other Service Business")).toBe("general_service");
    expect(isValidIndustrySelection("general_service")).toBe(false);
    expect(isValidIndustrySelection("")).toBe(false);
    expect(isValidIndustrySelection("unknown_vertical")).toBe(false);
  });

  it("preserves an Other industry as exact custom text", () => {
    const value = industrySelectionValue("general_service", "  হোম   টিউশন সার্ভিস ");
    expect(value).toBe("custom:হোম টিউশন সার্ভিস");
    expect(isValidIndustrySelection(value)).toBe(true);
    expect(industrySelectionValue("general_service", "")).toBe("");
    expect(industrySelectionValue("dental_clinic", "ignored")).toBe("dental_clinic");
  });

  it("recovers specific industry from metadata/auth only when merchant is generic", () => {
    expect(resolveIndustry("general_service", "bn", { metadata: { industry: "dental_clinic" } }))
      .toMatchObject({ value: "dental_clinic", label: "ডেন্টাল ক্লিনিক", selected: true, source: "metadata" });
    expect(resolveIndustry(null, "en", { authBusinessType: "gym" }))
      .toMatchObject({ value: "gym_fitness", selected: true, source: "auth" });
    expect(resolveIndustry("beauty_parlour", "en", { authBusinessType: "gym_fitness" }).value)
      .toBe("beauty_parlour");
    expect(resolveIndustry("general_service", "bn"))
      .toMatchObject({ label: "ইন্ডাস্ট্রি নির্বাচন করুন", selected: false, source: "missing" });
  });
});

describe("Signup industry survives to homepage label (regression)", () => {
  it("every signup selection round-trips: form value -> stored business_type -> homepage label", () => {
    for (const option of INDUSTRY_OPTIONS) {
      // signup form submits the template id; provision stores it verbatim
      const stored = industrySelectionValue(option.id, "");
      expect(isValidIndustrySelection(stored)).toBe(true);
      const resolved = resolveIndustry(stored, "en");
      expect(resolved.selected).toBe(true);
      expect(resolved.value).toBe(option.id);
      expect(resolved.label).toBe(option.name.en);
      expect(resolveIndustry(stored, "bn").label).toBe(option.name.bn);
    }
  });

  it("custom Other signup industry round-trips with its exact name", () => {
    const stored = industrySelectionValue("general_service", "হোম টিউশন সার্ভিস");
    expect(resolveIndustry(stored, "bn")).toMatchObject({
      selected: true,
      label: "হোম টিউশন সার্ভিস",
    });
  });

  it("legacy seed default general_service is missing, never a fake industry", () => {
    // Migration 0017 added business_type DEFAULT 'general_service' to
    // merchants created before signup industry existed (e.g. Shop A).
    const resolved = resolveIndustry("general_service", "en");
    expect(resolved.selected).toBe(false);
    expect(resolved.label).toBe("Select industry");
    expect(resolved.label).not.toContain("Service Business");
  });
});
