import { describe, expect, it } from "vitest";
import { withCampaign, withCampaignPath } from "./campaign";

describe("withCampaign", () => {
  it("ajoute les paramètres de campagne et l'emplacement", () => {
    const url = new URL(withCampaign("https://tndm.fr/soutenir", "bandeau"));
    expect(url.origin + url.pathname).toBe("https://tndm.fr/soutenir");
    expect(url.searchParams.get("mtm_campaign")).toBe("chatvote");
    expect(url.searchParams.get("mtm_source")).toBe("app.chatvote.org");
    expect(url.searchParams.get("mtm_medium")).toBe("referral");
    expect(url.searchParams.get("mtm_content")).toBe("bandeau");
  });

  it("conserve la query string et le fragment existants", () => {
    const url = new URL(withCampaign("https://tndm.fr/?a=1#don", "header"));
    expect(url.searchParams.get("a")).toBe("1");
    expect(url.hash).toBe("#don");
  });

  it("vide ou absente : chaîne vide", () => {
    expect(withCampaign("", "x")).toBe("");
    expect(withCampaign(undefined, "x")).toBe("");
  });

  it("URL invalide : rendue telle quelle", () => {
    expect(withCampaign("/relatif", "x")).toBe("/relatif");
  });
});

describe("withCampaignPath", () => {
  it("ajoute le chemin sans doubler le slash", () => {
    const url = new URL(withCampaignPath("https://tndm.fr/", "/contact", "c"));
    expect(url.pathname).toBe("/contact");
    expect(url.searchParams.get("mtm_content")).toBe("c");
  });

  it("base vide : chaîne vide", () => {
    expect(withCampaignPath("", "/contact", "c")).toBe("");
  });
});
