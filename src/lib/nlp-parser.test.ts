import { describe, expect, it } from "vitest";
import { parseQuickAddDeterministic } from "./nlp-parser";

describe("Natural Language Quick-Add Parser", () => {
  it("splits messy multi-thought brain dump into structured tasks with invisible labor tags", () => {
    const result = parseQuickAddDeterministic(
      "We're almost out of formula, need to wash bottles, and pay the water bill"
    );

    expect(result).toHaveLength(3);

    expect(result[0].title.toLowerCase()).toContain("formula");
    expect(result[0].category).toBe("errands");
    expect(result[0].isInvisibleLabor).toBe(true);
    expect(result[0].urgency).toBe("now");

    expect(result[1].title.toLowerCase()).toContain("bottles");
    expect(result[1].category).toBe("baby_care");

    expect(result[2].title.toLowerCase()).toContain("water bill");
    expect(result[2].category).toBe("admin_mental_load");
    expect(result[2].isInvisibleLabor).toBe(true);
  });

  it("extracts explicit minute estimates when provided", () => {
    const result = parseQuickAddDeterministic("Vacuum living room 25 mins");
    expect(result).toHaveLength(1);
    expect(result[0].estimatedMinutes).toBe(25);
    expect(result[0].category).toBe("cleaning");
  });
});
