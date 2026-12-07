import type { APIRoute } from "astro";
import { robotsTxt } from "../lib/seo";

// Prérendu au build. Le staging est exclu par l'en-tête X-Robots-Tag (Caddyfile),
// pas ici : un Disallow empêcherait les moteurs de lire ce noindex.
export const prerender = true;

export const GET: APIRoute = ({ site }) => {
  if (!site) throw new Error("`site` manquant dans astro.config.mjs");
  return new Response(robotsTxt(site), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
};
