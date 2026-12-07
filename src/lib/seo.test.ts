import { describe, expect, it } from "vitest";
import { canonicalPath, communePath } from "./seo";

describe("communePath", () => {
  it("renvoie / pour la commune par défaut (Saint-Saturnin)", () => {
    expect(communePath("63396")).toBe("/");
  });

  it("renvoie /?commune=<INSEE> pour les autres communes", () => {
    expect(communePath("71309")).toBe("/?commune=71309");
    expect(communePath("2A004")).toBe("/?commune=2A004");
  });
});

describe("canonicalPath", () => {
  it.each([
    ["/", "/"],
    ["/mentions-legales", "/mentions-legales"],
    ["/mentions-legales/", "/mentions-legales"],
    ["/politique-de-confidentialite//", "/politique-de-confidentialite"],
  ])("%s → %s", (input, expected) => {
    expect(canonicalPath(input)).toBe(expected);
  });
});
