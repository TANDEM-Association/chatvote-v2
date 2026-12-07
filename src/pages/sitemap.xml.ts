import type { APIRoute } from "astro";
import { COMMUNE_STATUSES } from "../data/availability";
import { sitemapPaths, sitemapXml } from "../lib/seo";

// Prérendu au build : la liste des communes ouvertes ne change qu'au déploiement.
export const prerender = true;

export const GET: APIRoute = ({ site }) => {
  if (!site) throw new Error("`site` manquant dans astro.config.mjs");
  return new Response(sitemapXml(site, sitemapPaths(COMMUNE_STATUSES)), {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
};
