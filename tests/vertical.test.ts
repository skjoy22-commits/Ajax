import { describe, it, expect } from "vitest";
import { BUSINESS_TEMPLATES } from "@/lib/business-templates";
import { VERTICAL_PROFILES, getIndustryLabel, getVerticalLabels } from "@/lib/vertical";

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
    expect(getIndustryLabel("general_service", "en")).not.toContain("_");
    expect(getIndustryLabel(null, "en")).toBe(getIndustryLabel("general_service", "en"));
    expect(getIndustryLabel("custom_home_service", "en")).toBe("Custom Home Service");
  });
});
