import { describe, expect, it } from "vitest";
import { createTestSchema, questionTypesConfigSchema } from "./schemas.js";
import { TestLevel } from "./enums.js";

describe("createTestSchema", () => {
  const base = {
    title: "Révision JavaScript",
    level: TestLevel.MID,
    technologies: [{ slug: "go", label: "Go", weight: 1 }],
    questionTypes: { mcqSingle: 60, mcqMulti: 15, open: 25 },
  };

  it("accepts a valid practice test", () => {
    const result = createTestSchema.safeParse(base);
    expect(result.success).toBe(true);
  });

  it("applies defaults", () => {
    const result = createTestSchema.parse(base);
    expect(result.kind).toBe("PRACTICE");
    expect(result.questionCount).toBe(10);
    expect(result.durationMinutes).toBe(20);
    expect(result.language).toBe("fr");
  });

  it("requires a title for every kind", () => {
    const { title: _title, ...noTitle } = base;
    expect(createTestSchema.safeParse(noTitle).success).toBe(false);
    expect(createTestSchema.safeParse({ ...base, kind: "COMPANY" }).success).toBe(true);
  });

  it("rejects question type mix not summing to 100", () => {
    const result = createTestSchema.safeParse({
      ...base,
      questionTypes: { mcqSingle: 50, mcqMulti: 15, open: 25 },
    });
    expect(result.success).toBe(false);
  });
});

describe("questionTypesConfigSchema", () => {
  it("defaults to 60/15/25", () => {
    const result = questionTypesConfigSchema.parse({});
    expect(result).toEqual({ mcqSingle: 60, mcqMulti: 15, open: 25 });
  });
});
