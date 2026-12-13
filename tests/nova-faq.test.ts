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
    expect(defaultQuestions("en").length).toBe(7);
    expect(defaultQuestions("bn").length).toBe(7);
    expect(defaultQuestions("en")[0]).toBe("How do I reschedule my booking?");
    expect(defaultQuestions("bn")[0]).toBe("আমি কীভাবে আমার বুকিং পুনঃনির্ধারণ করব?");
    expect(DEFAULT_QUESTIONS.length).toBe(7);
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
