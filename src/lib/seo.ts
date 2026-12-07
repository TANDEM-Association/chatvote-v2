// Référencement : URL canoniques, titres et descriptions. Fonctions pures, sans import Node.

import { DEFAULT_COMMUNE_CODE } from "./commune/commune-request";
import type { Commune } from "./commune/communes-index";

/**
 * Chemin canonique de la page d'une commune : `/` pour la commune par défaut,
 * sinon `/?commune=<INSEE>`. Tout autre paramètre (mtm_*, utm_*…) est écarté.
 */
export function communePath(code: string): string {
  return code === DEFAULT_COMMUNE_CODE
    ? "/"
    : `/?commune=${encodeURIComponent(code)}`;
}

/**
 * Chemin canonique d'une page sans paramètre : sans barre oblique finale
 * (`/mentions-legales` et `/mentions-legales/` répondent tous deux 200 ; les
 * liens du site utilisent la forme sans barre).
 */
export function canonicalPath(pathname: string): string {
  return pathname === "/" ? "/" : pathname.replace(/\/+$/, "") || "/";
}

/** Commune telle qu'affichée dans un titre : « Saint-Saturnin (63450) ». */
export function communeLabel(
  commune: Pick<Commune, "name" | "postalCodes">,
): string {
  const postalCode = commune.postalCodes[0];
  return postalCode ? `${commune.name} (${postalCode})` : commune.name;
}

/**
 * Titre et description de la page du chat d'une commune ouverte : propres à
 * chaque commune, pour ne pas présenter des pages en double aux moteurs.
 */
export function communePageMeta(
  commune: Pick<Commune, "name" | "postalCodes" | "departmentName">,
): { title: string; description: string } {
  return {
    title: `${communeLabel(commune)} : ce que décide votre mairie - ChatVote`,
    description: `Posez vos questions sur les décisions du conseil municipal de ${commune.name} (${commune.departmentName}) : des réponses simples, neutres et sourcées, tirées des procès-verbaux.`,
  };
}

/** Pages statiques indexables (hors pages de commune). */
export const STATIC_PAGES = [
  "/mentions-legales",
  "/politique-de-confidentialite",
] as const;

/**
 * Chemins du sitemap : l'accueil, les pages légales et chaque commune ouverte.
 * Les communes non ouvertes (noindex) n'y figurent pas.
 */
export function sitemapPaths(
  statuses: Readonly<Record<string, string>>,
): string[] {
  const communes = Object.entries(statuses)
    .filter(([, status]) => status === "available")
    .map(([code]) => communePath(code));
  return [...new Set(["/", ...communes, ...STATIC_PAGES])];
}

const escapeXml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

/** Sitemap XML (protocole sitemaps.org) des chemins donnés, sur l'origine `site`. */
export function sitemapXml(site: URL, paths: readonly string[]): string {
  const urls = paths
    .map(
      (path) =>
        `  <url><loc>${escapeXml(new URL(path, site).href)}</loc></url>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
}

/** robots.txt : tout est ouvert sauf les routes serveur (/api/). */
export function robotsTxt(site: URL): string {
  return `User-agent: *
Disallow: /api/

Sitemap: ${new URL("/sitemap.xml", site).href}
`;
}
