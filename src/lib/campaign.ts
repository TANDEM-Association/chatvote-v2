// Paramètres de campagne Matomo ajoutés aux liens sortants (tndm.fr) : nos liens
// sont en `rel="noreferrer"`, sans eux le trafic apparaîtrait comme « accès direct ».
// `mtm_content` distingue l'emplacement du lien (Soutenir et En savoir plus
// pointent vers la même page). Aucune donnée sur le visiteur.

export const CAMPAIGN_PARAMS = {
  mtm_campaign: "chatvote",
  mtm_source: "app.chatvote.org",
  mtm_medium: "referral",
} as const;

/**
 * Ajoute les paramètres de campagne à une URL absolue.
 * Vide ou absente : chaîne vide (lien masqué). URL invalide : rendue telle quelle.
 */
export function withCampaign(
  href: string | undefined,
  content: string,
): string {
  if (!href) return "";
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return href;
  }
  for (const [key, value] of Object.entries(CAMPAIGN_PARAMS)) {
    url.searchParams.set(key, value);
  }
  url.searchParams.set("mtm_content", content);
  return url.toString();
}

/** Ajoute un chemin à une URL de base (sans doubler le slash), puis la campagne. */
export function withCampaignPath(
  base: string | undefined,
  path: string,
  content: string,
): string {
  if (!base) return "";
  return withCampaign(`${base.replace(/\/$/, "")}${path}`, content);
}
