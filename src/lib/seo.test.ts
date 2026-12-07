import { describe, expect, it } from "vitest";
import {
  canonicalPath,
  communeLabel,
  communePageMeta,
  communePath,
  robotsTxt,
  sitemapPaths,
  sitemapXml,
} from "./seo";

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

describe("communePageMeta", () => {
  const saintSaturnin = {
    name: "Saint-Saturnin",
    postalCodes: ["63450"],
    departmentName: "Puy-de-Dôme",
  };

  it("met la commune et son code postal dans le titre", () => {
    expect(communePageMeta(saintSaturnin).title).toBe(
      "Saint-Saturnin (63450) : ce que décide votre mairie - ChatVote",
    );
  });

  it("met la commune et son département dans la description", () => {
    expect(communePageMeta(saintSaturnin).description).toContain(
      "conseil municipal de Saint-Saturnin (Puy-de-Dôme)",
    );
  });

  it("omet le code postal quand la commune n'en a pas", () => {
    expect(communeLabel({ name: "X", postalCodes: [] })).toBe("X");
  });
});

describe("sitemap", () => {
  const site = new URL("https://app.chatvote.org");

  it("liste l'accueil, les communes ouvertes et les pages légales, une seule fois", () => {
    expect(
      sitemapPaths({
        "63396": "available",
        "71309": "funded",
        "12345": "available",
      }),
    ).toEqual([
      "/",
      "/?commune=12345",
      "/mentions-legales",
      "/politique-de-confidentialite",
    ]);
  });

  it("échappe les URL dans le XML", () => {
    const xml = sitemapXml(site, ["/", "/?commune=1&x=2"]);
    expect(xml).toContain("<loc>https://app.chatvote.org/</loc>");
    expect(xml).toContain(
      "<loc>https://app.chatvote.org/?commune=1&amp;x=2</loc>",
    );
  });

  it("robots.txt bloque /api/ et pointe vers le sitemap", () => {
    const robots = robotsTxt(site);
    expect(robots).toContain("Disallow: /api/");
    expect(robots).toContain("Sitemap: https://app.chatvote.org/sitemap.xml");
  });
});
