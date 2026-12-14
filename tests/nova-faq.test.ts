import { describe, expect, it } from "vitest";
import {
  validateQuestion,
  validateAnswer,
  defaultQuestions,
  DEFAULT_QUESTIONS,
  isAnswered,
  answeredCount,
  publicFaqPayload,
  type NovaFaqRow,
} from "../lib/nova-faq";

describe("Nova FAQ — default questions integrity", () => {
  it("should have 7 canonical questions in both languages", () => {
    expect(DEFAULT_QUESTIONS.length).toBe(7);
    expect(defaultQuestions("en", null)[0]).toBe("How do I reschedule my booking?");
    expect(defaultQuestions("bn", null)[0]).toBe("আমি কীভাবে আমার বুকিং পুনঃনির্ধারণ করব?");
  });

  it("merges industry FAQ seeds on top of the 7 canonical ones", () => {
    const generic = defaultQuestions("en", "general_service").length;
    expect(generic).toBe(7 + 3); // 7 canonical + 3 general_service seeds
    const doctor = defaultQuestions("en", "doctor_chamber");
    expect(doctor.length).toBe(7 + 3);
    expect(doctor.some((q) => q.toLowerCase().includes("serial"))).toBe(true);
    const doctorBn = defaultQuestions("bn", "doctor_chamber");
    expect(doctorBn.some((q) => q.includes("সিরিয়াল"))).toBe(true);
  });
});

describe("Nova FAQ — validation", () => {
  it("validates question length and emptiness", () => {
    expect(validateQuestion("")).toBe("empty");
    expect(validateQuestion("   ")).toBe("empty");
    expect(validateQuestion("a")).toBeNull();
    expect(validateQuestion("x".repeat(201))).toBe("too_long");
    expect(validateQuestion("x".repeat(200))).toBeNull();
  });

  it("validates answer length", () => {
    expect(validateAnswer("")).toBeNull();
    expect(validateAnswer("a")).toBeNull();
    expect(validateAnswer("x".repeat(5001))).toBe("too_long");
    expect(validateAnswer("x".repeat(5000))).toBeNull();
  });
});

describe("Nova FAQ — pure helpers", () => {
  const sampleFaqs: NovaFaqRow[] = [
    {
      id: "1",
      merchant_id: "m1",
      question: "Q1",
      answer: "A1",
      enabled: true,
      created_at: "2026-11-20T00:00:00Z",
      updated_at: "2026-11-20T00:00:00Z",
    },
    {
      id: "2",
      merchant_id: "m1",
      question: "Q2",
      answer: "",
      enabled: true,
      created_at: "2026-11-20T00:00:00Z",
      updated_at: "2026-11-20T00:00:00Z",
    },
    {
      id: "3",
      merchant_id: "m1",
      question: "Q3",
      answer: "A3",
      enabled: false,
      created_at: "2026-11-20T00:00:00Z",
      updated_at: "2026-11-20T00:00:00Z",
    },
  ];

  it("calculates isAnswered correctly", () => {
    expect(isAnswered(sampleFaqs[0])).toBe(true);
    expect(isAnswered(sampleFaqs[1])).toBe(false);
    expect(isAnswered(sampleFaqs[2])).toBe(false);
  });

  it("counts answered items correctly", () => {
    expect(answeredCount(sampleFaqs)).toBe(1);
  });

  it("formats public payload with enabled and answered items only", () => {
    const payload = publicFaqPayload(sampleFaqs);
    expect(payload).toEqual([{ question: "Q1", answer: "A1" }]);
  });
});
