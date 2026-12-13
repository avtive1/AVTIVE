import { describe, expect, it } from "vitest";
import {
  calculateProfileCompletion,
  getNextIncompleteProfileTarget,
  getProfileCompletionTheme,
} from "@/features/dashboard/dashboard.utils";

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

  it("never returns 100% when required fields (name or title) or any section is missing", () => {
    expect(
      calculateProfileCompletion({
        fullName: "",
        title: "Founder",
        organization: "Avtive",
        about: "Bio",
        avatarUrl: "https://example.com/avatar.png",
        linksCount: 2,
        contactConfigured: true,
        skillsCount: 3,
      })
    ).toBeLessThan(100);

    expect(
      calculateProfileCompletion({
        fullName: "Syed Mesum Raza",
        title: "",
        organization: "Avtive",
        about: "Bio",
        avatarUrl: "https://example.com/avatar.png",
        linksCount: 2,
        contactConfigured: true,
        skillsCount: 3,
      })
    ).toBeLessThan(100);
  });

  it("maps color tiers accurately: 0–49% red, 50–99% yellow/orange, 100% green", () => {
    expect(getProfileCompletionTheme(0).tier).toBe("low");
    expect(getProfileCompletionTheme(0).barClass).toContain("red");
    expect(getProfileCompletionTheme(49).tier).toBe("low");
    expect(getProfileCompletionTheme(49).barClass).toContain("red");

    expect(getProfileCompletionTheme(50).tier).toBe("medium");
    expect(getProfileCompletionTheme(50).barClass).toContain("amber");
    expect(getProfileCompletionTheme(99).tier).toBe("medium");
    expect(getProfileCompletionTheme(99).barClass).toContain("amber");

    expect(getProfileCompletionTheme(100).tier).toBe("complete");
    expect(getProfileCompletionTheme(100).barClass).toContain("emerald");
  });

  it("links incomplete profiles to the next missing profile section", () => {
    expect(
      getNextIncompleteProfileTarget({
        fullName: "Alex",
        title: "",
        organization: "",
        about: "",
        avatarUrl: null,
        linksCount: 0,
      }).href
    ).toBe("/profile");

    expect(
      getNextIncompleteProfileTarget({
        fullName: "Alex",
        title: "Engineer",
        organization: "Acme",
        about: "Bio",
        avatarUrl: "https://example.com/a.png",
        linksCount: 0,
        contactConfigured: false,
        skillsCount: 0,
      }).href
    ).toBe("/profile/contact");

    expect(
      getNextIncompleteProfileTarget({
        fullName: "Alex",
        title: "Engineer",
        organization: "Acme",
        about: "Bio",
        avatarUrl: "https://example.com/a.png",
        linksCount: 0,
        contactConfigured: true,
        skillsCount: 0,
      }).href
    ).toBe("/profile/social-links");

    expect(
      getNextIncompleteProfileTarget({
        fullName: "Alex",
        title: "Engineer",
        organization: "Acme",
        about: "Bio",
        avatarUrl: "https://example.com/a.png",
        linksCount: 2,
        contactConfigured: true,
        skillsCount: 0,
      }).href
    ).toBe("/profile/expertise");
  });
});
