// Référencement : URL canoniques. Fonctions pures, sans import Node.

import { DEFAULT_COMMUNE_CODE } from "./commune/commune-request";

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
