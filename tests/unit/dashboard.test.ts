import { describe, expect, it } from "vitest";
import { calculateProfileCompletion } from "@/features/dashboard/dashboard.utils";

describe("Dashboard profile completion metrics", () => {
  it("computes genuine completion percentage without inflation", () => {
    expect(
      calculateProfileCompletion({
        fullName: "",
        title: "",
        organization: "",
        about: "",
        avatarUrl: null,
        linksCount: 0,
      })
    ).toBe(0);

    expect(
      calculateProfileCompletion({
        fullName: "Syed Mesum Raza",
        title: "Founder",
        organization: "Avtive",
        about: "",
        avatarUrl: null,
        linksCount: 0,
      })
    ).toBe(50);

    expect(
      calculateProfileCompletion({
        fullName: "Syed Mesum Raza",
        title: "Founder",
        organization: "Avtive",
        about: "Building digital networking tools.",
        avatarUrl: "https://example.com/avatar.png",
        linksCount: 1,
      })
    ).toBe(100);
  });
});
