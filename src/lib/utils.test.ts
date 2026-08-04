import { describe, expect, it } from "vitest";

import { cn } from "./utils";

describe("cn", () => {
  it("lets a later Tailwind class override an earlier one in the same group", () => {
    // Plain clsx would emit both and let CSS source order decide, which makes
    // component `className` props unreliable overrides.
    expect(cn("px-2", "px-4")).toBe("px-4");
  });

  it("keeps classes from different groups", () => {
    expect(cn("px-2", "py-4")).toBe("px-2 py-4");
  });

  it("drops falsy conditional classes", () => {
    expect(cn("base", false && "hidden", undefined, "extra")).toBe("base extra");
  });
});
