# ChatVote — nouveau site (coquille + widget Zaq)

Langue du projet : **français** (UI, commentaires de contenu, README). Le code et les noms de fichiers restent en anglais.

## Objectif

Recréer ChatVote en version minimale. Le site ne contient que :

1. un **bandeau** d'information (au-dessus du header),
2. un **header** (logos ChatVote et Tandem),
3. le **widget de chat Zaq**, qui remplit l'espace entre le header et le footer (application distincte, autre domaine, intégrée via son script `embed.js`),
4. un **footer** simple.

Toute la logique métier (IA, données, historique des conversations) vit chez Zaq. Le site ne contient que la logique nécessaire à l'intégration : **trois routes serveur** : l'endpoint qui signe le jeton d'identité du visiteur (voir « Intégration du widget Zaq »), la page d'accueil, rendue à la demande selon la commune choisie (voir « Sélecteur de commune »), et la route qui sert les PV augmentés depuis leur stockage (voir « PV augmentés »).

Référence historique : `https://app.chatvote.org/chat?municipality_code=63396` (ancienne version, Next.js).
Commune par défaut : **Saint-Saturnin (INSEE 63396)**. La commune se choisit via `?commune=<INSEE>` (voir « Sélecteur de commune »).

Historique : une première version intégrait le chat via notre propre iframe (code commune + `userID` en paramètres d'URL). Elle a été **supprimée** au profit du widget Zaq ; elle reste récupérable dans l'historique Git.

## Décisions actées (ne pas remettre en cause sans validation)

| Sujet | Décision |
|---|---|
| Framework | **Astro 7.x**, site **statique** par défaut ; **trois routes à la demande** (`/api/widget-identity`, `index.astro` et `/api/pv/…`) |
| PV augmentés | **Hors du repo**, dans un stockage objet (Scaleway), lus par le serveur ; pas d'API dédiée |
| Node | **24 LTS** (Astro 7 exige ≥ 22.12, versions paires uniquement). `.nvmrc` + `engines` |
| Langage | TypeScript strict |
| Gestionnaire | **pnpm** (champ `packageManager` dans `package.json`) |
| Lint / format | **Biome** + `astro check` (Biome ne couvre que partiellement les `.astro`) |
| CSS | **Natif uniquement**. Pas de Tailwind. Variables CSS, nesting, `dvh`, `@layer`, styles scopés Astro |
| Approche | **Mobile-first** (media queries en `min-width`) |
| Thème | **Sombre unique**. Pas de thème clair, pas de bascule, pas de `prefers-color-scheme`. Le widget est forcé en sombre via `updateSettings` |
| Hébergement | **Scaleway** (cluster Kapsule, Traefik + cert-manager pour le HTTPS) avec l'adapter **`@astrojs/node`** (mode standalone). Un pod = Astro + **Caddy** (en-têtes de sécurité par chemin). Voir « Déploiement Scaleway » |
| Config | Variables d'environnement `PUBLIC_*` (navigateur) et variables **serveur** sans préfixe pour les secrets (`astro:env`) |
| Analytics | **Matomo auto-hébergé** (`https://stats.tndm.fr`, site 3), **sans cookie de suivi** ; opposition par case à cocher (voir « Mesure d'audience ») |
| Chat | **Widget Zaq** (`embed.js`), pas d'iframe maison |
| Identité visiteur | `user_id` = UUID v4 généré par l'endpoint, dans un cookie `userID` **HttpOnly**, pour que Zaq reconnaisse le visiteur et affiche son historique |
| Langue du site | Français uniquement (`lang="fr"`), pas d'i18n |
| Pages légales | `/mentions-legales` et `/politique-de-confidentialite` (statiques, mise en page `LegalPage.astro`, liens dans le footer) |
| Liens (don, en savoir plus, logos) | Variables d'environnement ; lien vide = bouton ou lien masqué |

Fichier réservé Astro 7 : ne **pas** créer `src/fetch.ts` (routage avancé).

## Intégration du widget Zaq

Docs de référence : [guide d'intégration Zaq](https://github.com/www-zaq-ai/web_widget/blob/main/docs/integration-guideline.md), [Astro : rendu à la demande](https://docs.astro.build/en/guides/on-demand-rendering/). Notre analyse initiale (`docs/ZAQ-WIDGET-INTEGRATION.en.md`) a été supprimée (récupérable dans l'historique Git).

### Fonctionnement côté Zaq

- `embed.js` crée lui-même `<iframe id="zaq-widget">` dans le conteneur indiqué par l'attribut `iframe-location-id`.
- L'identité passe **uniquement** par un **JWT signé HS256**, produit par un backend : claims `widget_id`, `user_id` (≤ 255 octets, non vide), `iss`, `aud` (doivent correspondre à la config Zaq), `iat`, `exp` (> `iat`, 7 jours max par défaut), `jti` (16–255 car., aléatoire), `nbf` et `profile` optionnels. **Toute autre claim est rejetée** (dont `conversation_id` et `prompt_context`). Premier usage du jeton dans les 5 s : un jeton neuf par appel. En-tête : `{"alg":"HS256","typ":"JWT"}`.
- `embed.js` récupère et renouvelle **lui-même** le jeton : attribut `data-token-url` (chemin same-origin de notre site, appelé en `GET`, réponse `{ identity_token }`, `no-store`). `data-widget-url` = URL de l'iframe (`<ORIGINE_ZAQ><PREFIXE>/widget/<id>`, préfixe `PUBLIC_ZAQ_PATH_PREFIX` = `/channels` en staging, script en `<PREFIXE>/web_widget/assets/embed.js`). Plus d'appel à `init`.
- Reprise de conversation et contexte côté navigateur, une fois le widget prêt : `zaq.widget.updateContext({ conversation_id })` (Zaq vérifie que la conversation appartient au visiteur ; un identifiant inconnu échoue sans créer de conversation) ou, sans identifiant, `updateContext({ prompt_context })` (appliqué à la première question seulement).
- Le widget émet sur l'iframe `#zaq-widget` : `zaq:ready`, `zaq:authenticated`, `zaq:authentication-required`, `zaq:disconnected` (`event.detail.reason` : `expired`, `store_unavailable`, `backend_revoked`) et `zaq:conversation` (`event.detail.conversation_id`, au premier message). Le renouvellement du jeton est géré par `embed.js`.
- Réglages : `zaq.widget.getSettings()` / `updateSettings({ theme, language })` (`theme` : light, dark, auto ; `language` : en, fr, ar).
- Les **origines autorisées** (localhost:4321, previews Vercel, domaine final) se configurent dans le back-office Zaq (`/bo/channels/retrieval/web_widget`).
- Le CSS de notre page **ne traverse pas l'iframe**. Le style du widget passe par l'attribut `stylesheet-url` de `embed.js` : la feuille est chargée **dans l'iframe** et définit les propriétés personnalisables `--zaq-widget-*` (couleurs, police, rayon, largeur max, marge ; voir `docs/zaq-styling-guideline.md`, fourni par Zaq). Pas de `@layer`, pas de `!important`. L'URL relative est résolue contre l'origine de **notre** page ; les URL à l'intérieur de la feuille (polices) le sont contre la feuille. La CSP **du widget** doit autoriser notre domaine (`style-src`, `font-src`) : à vérifier avec Zaq, y compris pour chaque preview Vercel.

### Notre implémentation

- `src/components/ZaqWidget.astro` : conteneur `#iframe-zaq`, script `embed.js` (URL construite depuis `PUBLIC_ZAQ_URL`, `data-widget-id` depuis `PUBLIC_ZAQ_WIDGET_ID`), `stylesheet-url="/zaq-widget.css"`, script bundlé `zaq-widget.ts`, styles globaux du conteneur, et un **bloc d'accueil** (logo ChatVote + texte de présentation) placé derrière l'iframe, que le widget recouvre dès qu'on l'utilise.
- `src/scripts/zaq-widget.ts` : attend que `zaq.widget` existe, attend `zaq:ready` pour appliquer `updateSettings` puis `updateContext` (conversation du cookie pour la commune courante, sinon le `prompt_context` de la commune), et écrit le cookie `conversationId` sur `zaq:conversation`.
- `src/pages/api/widget-identity.ts` (`prerender = false`) : GET same-origin uniquement (`Origin`, sinon `Sec-Fetch-Site: same-origin`), génère ou relit le `userID`, signe le jeton, répond `{ identity_token }` avec `Cache-Control: no-store`.
- `src/lib/zaq-identity.ts` (signature, serveur), `src/lib/zaq-ids.ts` (noms de cookies et validation, partagé serveur/navigateur, **sans import Node**), `src/lib/conversation-cookie.ts` (écriture du cookie dans le navigateur).
- `astro.config.mjs` : adapter Node, `security.allowedDomains` et schéma `astro:env` (secrets serveur).

### Identité, cookies et contexte

- **`user_id`** : UUID v4 généré par l'endpoint, stocké dans le cookie **`userID`** posé par le **serveur** (`HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`, durée `PUBLIC_USER_ID_COOKIE_MAX_AGE`, pas de `Domain`). Réutilisé aux visites suivantes ; valeur absente ou invalide : nouvel UUID. Le JavaScript de la page ne peut pas le lire.
- **`conversation_id`** : cookie **`conversationId`** posé par le **navigateur** (`Secure`, `SameSite=Lax`, `Path=/`, même durée), de valeur **`<codeCommune>:<conversationId>`**. Relu pour `updateContext({ conversation_id })` seulement si la commune correspond ; l'ancien format (sans commune) est ignoré. Identifiant validé (`[A-Za-z0-9_-]{1,255}`) avant usage. À valider avec Zaq en staging.
- **`prompt_context`** : construit par `buildPromptContext` (`src/lib/commune/prompt-context.ts`) à partir de nos données (nom, code postal ou département), transmis au navigateur via les attributs `data-*` de `.stage[data-chat-frame]` et envoyé par `updateContext`. Zaq ne gère pas de code commune.
- **Jeton** : HS256, durée 7 jours, `jti` aléatoire.
- Le `userID` est un identifiant **pseudonyme, pas une authentification**.
- Ne jamais logguer ni afficher le `userID` ni le jeton.

### Développement local avec le widget (ngrok)

Le widget tourne sur une adresse publique (ngrok) et son iframe charge `/zaq-widget.css` et `/fonts/*` depuis `localhost:4321`. Deux protections bloquent cela en local, **sans effet en production (Caddy)** :

- **Chrome (Local Network Access)** : une page publique ne peut pas appeler `localhost`. Mettre `chrome://flags/#local-network-access-check` sur *Disabled* (profil de dev uniquement, à remettre sur Default ensuite) ou autoriser « Accès au réseau local » pour le site ngrok.
- **Serveur de dev Astro 7** : il répond 403 « Cross-origin request blocked » aux sous-ressources cross-site sans en-tête `Origin`. Le plugin `dev-allow-zaq-assets` d'`astro.config.mjs` retire `Sec-Fetch-Site` pour ces seuls chemins (`/zaq-widget.css`, `/fonts/*`), en dev uniquement. Les CORS du serveur de dev sont ouverts (`server.headers`, `vite.server.cors`) pour la même raison.
- Sans cela, modifier les variables `--zaq-widget-*` directement dans DevTools (contexte de l'iframe) puis recopier les valeurs dans `public/zaq-widget.css`.

### Secrets et variables d'environnement

Variables **serveur** (jamais de préfixe `PUBLIC_`, jamais dans le code ni dans Git) : `ZAQ_SIGNING_KEY` (fournie par Zaq), `ZAQ_ISSUER`, `ZAQ_AUDIENCE`. Elles vont dans `.env` (gitignoré) en local et dans le secret Kubernetes `web-env` (lu par le pod) en production. `ZAQ_ISSUER` / `ZAQ_AUDIENCE` valent pour l'instant les **valeurs d'exemple du guide Zaq** (`test-widget` / `zaq-web-widget`) : à confirmer.

`.env.example` (référence) :

```
# Durée de vie des cookies userID et conversationId, en secondes (provisoire : 12 mois)
PUBLIC_USER_ID_COOKIE_MAX_AGE=31536000
# Liens sortants : sans paramètres, les tags de campagne Matomo (mtm_*) sont
# ajoutés par le code (src/lib/campaign.ts). Vide = lien masqué.
PUBLIC_DONATE_URL=https://tndm.fr/soutenir
PUBLIC_LOGO_HREF=
# Lien du logo Tandem dans le header
PUBLIC_LOGO_TANDEM_HREF=https://tndm.fr/
# Lien « En savoir plus » du bandeau
PUBLIC_MORE_URL=https://tndm.fr/

# --- Matomo (mesure d'audience, sans cookie de suivi) ---
# URL de l'instance Matomo, sans slash final (vide = désactivé).
# Son origine doit aussi figurer dans la CSP de deploy/base/Caddyfile.
PUBLIC_MATOMO_URL=https://stats.tndm.fr
# Identifiant du site ChatVote dans Matomo (3). Matomo ignore les visites dont
# l'adresse n'est pas déclarée pour ce site (seule app.chatvote.org l'est).
PUBLIC_MATOMO_SITE_ID=3

# --- Widget Zaq ---
# URL de base du serveur Zaq (prod). Écrite en dur dans deploy/base/Caddyfile (CSP, CORS) : à garder cohérente
PUBLIC_ZAQ_URL=https://zaq.chatvote.org
# Préfixe de déploiement Zaq (vide si Zaq est servi à la racine)
PUBLIC_ZAQ_PATH_PREFIX=/channels
# Identifiant du widget (back-office Zaq). Obligatoire : le build échoue sans.
PUBLIC_ZAQ_WIDGET_ID=
# Côté serveur uniquement (jamais de préfixe PUBLIC_)
# Clé de signature des jetons d'identité (HS256), fournie par Zaq
ZAQ_SIGNING_KEY=
# Doivent correspondre à identity_issuer / identity_audience côté Zaq
ZAQ_ISSUER=
ZAQ_AUDIENCE=

# --- PV augmentés ---
# Dossier pv/ du bucket Scaleway (avec /pv), lu par le serveur uniquement.
# Vide = aucun compte rendu.
PV_BASE_URL=
```

## Sélecteur de commune

Le plan et la recette détaillés (`docs/commune-selector-plan.md`) ont été supprimés une fois le sélecteur livré (récupérables dans l'historique Git).

- `index.astro` est rendue à la demande : `?commune=<INSEE>` absent → Saint-Saturnin ; format invalide → 302 vers `/` ; code inconnu → 404 ; commune connue mais dont le statut (`src/data/availability.ts`) n'est pas `available` → page « non disponible » **sans** script Zaq (ni jeton ni cookie), texte selon le statut ; `available` → widget avec `prompt_context`.
- L'URL est la seule source de vérité : changer de commune = navigation complète (Zaq n'a pas d'API de nouvelle conversation). Pas de `localStorage`.
- Données statiques : snapshot geo.api.gouv.fr dans `data/communes/` (sha256 vérifié), index généré par `pnpm build:data` (lancé avant `dev`, `build`, `check`). Statut d'une commune : table `COMMUNE_STATUSES` (`code INSEE → statut`), mise à jour manuelle ; absente de la table = `unfunded`. Statuts : `available` (widget), `unfunded` (non financée), `partially-funded` (en cours de financement), `funded` (financée, en cours d'ajout). Seul `available` est indexable ; les trois autres sont `noindex`. Le fichier est embarqué dans le bundle navigateur (recherche) : aucune donnée financière dedans.
- EPCI préparés (types, `institution`), données à importer plus tard.
- Le kit de portage `refactor-commune-selector/` a été supprimé (récupérable dans l'historique Git).

## PV augmentés (comptes rendus)

Synthèses des procès-verbaux de conseils municipaux, produites hors du site par l'équipe (une paire `.md` + `.pdf` par séance), affichées dans la modale « Comptes rendus ». Consignes de format v1 transmises à l'équipe : document « PV augmentés : consignes de format pour ChatVote » (Claude Docs). Le module `src/lib/pv/pv-format.ts` en est la version exécutable.

- **Stockage** : hors du repo, bucket Scaleway Object Storage `chatvote-pv-augmentes` (fr-par, versioning activé, ni chiffrement ni verrouillage d'objet). Bucket **privé** (contenu non listable), chaque fichier en lecture **publique** : à rendre public après chaque envoi, sinon il répond 403 (traité comme « pas de PV »). Organisation : `pv/<INSEE>/<AAAA-MM-JJ>.md`, `.pdf` et `pv/<INSEE>/index.json`. Seconde séance le même jour : suffixe `-2`.
- **Index** : `pnpm pv:index <dossier>` (avant l'envoi) valide l'en-tête de chaque `.md` et écrit `index.json` par commune (séances de la plus récente à la plus ancienne). Un PV non conforme bloque l'index de sa commune. `source_url`, `source_sha256` ou `skill_version` vides : simples avertissements.
- **Lecture** (`src/lib/pv/pv-store.ts`, serveur) : GET sur `PV_BASE_URL`, sans clé. Cache mémoire 5 min (30 s pour une erreur), délai maximal 4 s. Seules les séances listées dans l'index sont lues. Stockage absent ou en panne : la page fonctionne, la modale affiche un message.
- **Affichage** : la liste vient de l'index, lu au rendu de `index.astro`. Le PV complet est chargé à la première ouverture depuis `/api/pv/<INSEE>/<id>.html`. Le PDF passe par `/api/pv/<INSEE>/<id>.pdf` (relayé) : le navigateur ne parle qu'à notre domaine, la CSP ne change pas.
- **Markdown non fiable** (rédigé avec une IA) : converti par `satteri` (moteur d'Astro 7, binaire natif) sans HTML brut, images ni liens autres que `http(s)`/`mailto` ; le titre `#` est retiré (redondant avec l'en-tête de la vue).

## Mesure d'audience (Matomo)

- Instance **auto-hébergée par Tandem** : `https://stats.tndm.fr` (domaine stable ; l'infra prévient avant tout changement car la CSP en dépend). ID de site **3** (ChatVote ; tndm.fr = 1). Administration réservée au réseau privé (ZTNA) ; seuls `matomo.js` et `matomo.php` sont publics.
- `src/scripts/matomo.ts` (bundlé, pas de script inline : CSP) charge `matomo.js` avec `disableCookies`, `setDoNotTrack`, `trackPageView`, `enableLinkTracking`. Variables `PUBLIC_MATOMO_URL` et `PUBLIC_MATOMO_SITE_ID` ; l'une des deux vide = suivi désactivé.
- **Matomo ignore les visites dont l'adresse n'est pas déclarée** pour le site : seule `app.chatvote.org` l'est. Si la production est servie ailleurs, demander à l'infra de l'ajouter. Previews et `localhost` ne sont pas comptés.
- Réglages de l'instance (confirmés par l'infra) : IP anonymisée sur 2 octets, Do Not Track pris en charge, journaux de visite supprimés à **90 jours**, pas de User ID / sessions / heatmaps / formulaires, extensions verrouillées. Pas de base GeoIP (aucune localisation par IP) ; un pays approximatif peut venir de la langue du navigateur : écrire « la localisation par adresse IP n'est pas utilisée », pas « la localisation n'est pas collectée ».
- **Opposition** : case à cocher dans `/politique-de-confidentialite` (`src/scripts/matomo-optout.ts`, fonctions `optUserOut` / `forgetUserOptOut` / `isUserOptedOut` de `matomo.js`). L'iframe d'opposition Matomo **n'est pas publiée** (partie de l'interface d'administration). Le choix est mémorisé par le cookie first-party `mtm_consent_removed`, posé **seulement après une opposition**.
- **Liens sortants vers tndm.fr** : `src/lib/campaign.ts` ajoute `mtm_campaign=chatvote`, `mtm_source=app.chatvote.org`, `mtm_medium=referral` et `mtm_content=<emplacement>` (header-logo, header-soutenir, bandeau-soutenir, bandeau-en-savoir-plus, commune-<statut>, *-contact). Nécessaire car nos liens sont en `rel="noreferrer"`. Les variables d'environnement restent des URL nues.
- CSP : `https://stats.tndm.fr` dans `script-src`, `connect-src`, `img-src` ; **pas** dans `frame-src`. Test : `src/matomo-csp.test.ts`.

## Référencement (SEO)

- **Seul `app.chatvote.org` est indexable** : Caddy envoie `X-Robots-Tag: noindex, nofollow` pour tout autre nom d'hôte (staging compris). `robots.txt` reste identique partout (un `Disallow` empêcherait de lire ce noindex).
- **URL canonique** (`src/lib/seo.ts`) toujours sur `site` (production), sans paramètres de suivi : `/` pour Saint-Saturnin, `/?commune=<INSEE>` pour les autres communes ouvertes, chemins sans barre oblique finale. Reprise dans `og:url`. Pas de `canonical` sur les pages `noindex`.
- Page du chat : titre et description propres à la commune (`communePageMeta`), `<h1>` masqué à l'écran avec le nom de la commune, données structurées JSON-LD (`chatJsonLd` : association Tandem avec le même `@id` que tndm.fr, site et application). Le JSON-LD n'est pas exécuté : la CSP ne s'y applique pas.
- `robots.txt` (bloque `/api/`) et `sitemap.xml` (accueil, communes `available`, pages légales) sont prérendus : ouvrir une commune met le sitemap à jour au déploiement suivant.
- Icônes : `favicon.svg`, `favicon-96.png`, `apple-touch-icon.png` (générés depuis le SVG) ; `/favicon.ico` est réécrit vers le PNG par Caddy.
- 404 : `src/pages/404.astro` (prérendue, `noindex`) pour toute route inconnue ; un code commune inconnu garde sa page dans `index.astro`.

## Contraintes de confidentialité

- Pas d'analytics tiers (la mesure d'audience est Matomo, auto-hébergé), pas de Google Fonts, pas de CDN. **Exception actée : le script du widget Zaq** (hébergé et exploité par Tandem, mais d'une autre origine : il s'exécute dans notre page avec accès à son DOM et à ses cookies non-HttpOnly). La confiance accordée à Zaq est à valider (voir « À trancher »).
- **Deux cookies first-party** : `userID` (HttpOnly, posé par le serveur) et `conversationId` (posé par le navigateur). Seul autre cookie possible : `mtm_consent_removed` (Matomo), uniquement si le visiteur s'oppose à la mesure d'audience. Aucun `localStorage`/`sessionStorage` dans notre page (le widget pourrait en utiliser dans sa propre origine : à vérifier).
- **Le widget pose aussi son propre cookie** `_zaq_key` (origine Zaq, `Secure`, `HttpOnly`, `SameSite=None`), donc un cookie tiers dans notre iframe : à faire expliquer par Zaq et à intégrer à l'analyse RGPD (constaté à la lecture de la réponse de `/widget/13`).
- Le `userID` est un UUID aléatoire : il ne contient **aucune donnée personnelle** et n'est jamais dérivé d'informations sur l'utilisateur (IP, user-agent, etc.). Lié à un historique de conversation, il reste une donnée **pseudonyme** au sens du RGPD.
- Polices, logos et favicon sont **servis localement** (aucun hotlink).
- Zaq reçoit l'adresse IP des visiteurs (il est hébergé par Tandem : pas de transfert à un tiers).

### CSP et en-têtes (`deploy/base/Caddyfile`)

Rendre la règle vérifiable techniquement. État actuel (à valider sur le staging : la CSP ne s'applique **pas** en `pnpm dev`) :

```
default-src 'self';
script-src 'self' <ORIGINE_ZAQ> https://stats.tndm.fr;
style-src 'self';
font-src 'self';
img-src 'self' data: https://stats.tndm.fr;
connect-src 'self' <ORIGINE_ZAQ> wss://<HOTE_ZAQ> https://stats.tndm.fr;
frame-src <ORIGINE_ZAQ>;
base-uri 'self';
form-action 'none';
frame-ancestors 'none'
```

- `<ORIGINE_ZAQ>` = origine exacte de `PUBLIC_ZAQ_URL`, jamais `*`. Elle est **écrite en dur** comme valeur par défaut de `ZAQ_ORIGIN` / `ZAQ_HOST` dans `deploy/base/Caddyfile` (l'overlay `deploy/overlays/staging` les surcharge) : à mettre à jour quand l'URL Zaq change (`caddyfile.test.ts` vérifie la cohérence avec `.env.example`).
- Pas de `'unsafe-inline'` : `build.inlineStylesheets: 'never'` et `vite.build.assetsInlineLimit: 0` dans `astro.config.mjs`, scripts bundlés en fichiers.
- `/fonts/*` envoie `Access-Control-Allow-Origin: <ORIGINE_ZAQ>` : la police Manrope est chargée depuis l'iframe du widget (cross-origin, CORS requis). `/zaq-widget.css` a le même en-tête CORS et un cache court (1 h). En local, `astro dev` n'applique pas le Caddyfile : `server.headers` dans `astro.config.mjs` envoie `Access-Control-Allow-Origin: *` (feuille et polices publiques).
- `Permissions-Policy` restrictive (avec `clipboard-write` pour l'origine Zaq), `Referrer-Policy`, `X-Content-Type-Options`, `X-Frame-Options: DENY`.
- `img-src`, `style-src` et `font-src` devront peut-être inclure l'hôte Zaq : le guide ne les liste pas, à valider en recette.

## Déploiement Scaleway

Cluster Kapsule `k8s-ingestion` (Paris), où tourne déjà Zaq (`chatvote-prod`, `chatvote-staging`). Traefik (IP `51.159.27.173`) et cert-manager (`ClusterIssuer letsencrypt-prod`) existent. Registry : `rg.fr-par.scw.cloud/chatvote-v2/web`.

1. **Image** (nœuds en x86 : `--platform linux/amd64` sur Mac Apple). Les `PUBLIC_*`, `PUBLIC_ZAQ_WIDGET_ID` (obligatoire) et `PV_BASE_URL` sont **figées au build** : les mettre dans le secret du pod n'a aucun effet, il faut reconstruire l'image :
   ```
   docker build --platform linux/amd64 \
     --build-arg PUBLIC_ZAQ_URL=… \
     --build-arg PUBLIC_ZAQ_PATH_PREFIX=/channels \
     --build-arg PUBLIC_ZAQ_WIDGET_ID=… \
     --build-arg PUBLIC_MATOMO_URL=https://stats.tndm.fr \
     --build-arg PUBLIC_MATOMO_SITE_ID=3 \
     --build-arg PV_BASE_URL=https://chatvote-pv-augmentes.s3.fr-par.scw.cloud/pv \
     --build-arg PUBLIC_DONATE_URL=https://tndm.fr/soutenir \
     --build-arg PUBLIC_LOGO_TANDEM_HREF=https://tndm.fr/ \
     --build-arg PUBLIC_MORE_URL=https://tndm.fr/ \
     -t rg.fr-par.scw.cloud/chatvote-v2/web:<tag> .
   ```
   puis `docker push`. Valeurs par environnement : **staging** `PUBLIC_ZAQ_URL=https://zaq-staging.51.159.27.173.sslip.io`, `PUBLIC_ZAQ_WIDGET_ID=3` ; **prod** `PUBLIC_ZAQ_URL=https://zaq.chatvote.org`, `PUBLIC_ZAQ_WIDGET_ID=9`. Un lien (`PUBLIC_DONATE_URL`, `PUBLIC_LOGO_TANDEM_HREF`, `PUBLIC_MORE_URL`) omis au build = bouton ou lien masqué.
2. **Secret d'exécution** `web-env` (namespace du déploiement) : `ZAQ_SIGNING_KEY`, `ZAQ_ISSUER`, `ZAQ_AUDIENCE` seulement : ce sont les seules variables lues à l'exécution. Jamais dans Git.
3. **Manifestes** (kustomize : `deploy/base` + un overlay par environnement). Le tag de l'image se règle dans `deploy/overlays/<env>/kustomization.yaml`. Vérifier le rendu puis déployer : `kubectl kustomize deploy/overlays/staging`, `kubectl diff -k deploy/overlays/staging`, `kubectl apply -k deploy/overlays/staging` (idem `prod`). Les overlays fixent le namespace, le domaine et l'origine Zaq (staging : Zaq de staging). Les secrets `web-env` et `scaleway-registry` doivent exister dans le namespace.
4. **DNS** (zone hors Scaleway et hors Vercel) : enregistrement A du nom d'hôte vers `51.159.27.173`.
5. Derrière Traefik, `security.allowedDomains` (`**.chatvote.org`, https) permet à Astro de reconstruire l'URL publique ; sans lui, `/api/widget-identity` refuse les requêtes qui portent un en-tête `Origin`. Caddy garde les `X-Forwarded-*` de Traefik (`trusted_proxies`).
6. **HTTP → HTTPS** : `deploy/base/http-redirect.yaml` (Middleware Traefik `redirectScheme` + IngressRoute sur l'entrée `web`, 301). Hôte remplacé par l'overlay staging ; en prod, `legacy-redirect.yaml` couvre aussi `chatvote.org` et `www`. Les validations HTTP-01 de cert-manager restent prioritaires (règle plus longue).
7. Le Caddyfile ne se teste pas en `pnpm dev` : vérifier avec `curl -I` sur la page, `/fonts/Manrope-Variable.woff2` et `/zaq-widget.css`, et la console du navigateur (aucune erreur CSP).

## Structure du projet

```
src/
  layouts/BaseLayout.astro     bandeau + header + <main> + footer
  components/
    AnnouncementBar.astro
    Header.astro
    ZaqWidget.astro            conteneur + script embed.js + accueil
    CommuneTrigger / CommunePopover / CommuneUnavailable
    Footer.astro
  scripts/zaq-widget.ts        settings, updateContext, cookie conversationId
  scripts/matomo.ts            suivi Matomo (sans cookie de suivi)
  scripts/matomo-optout.ts     case d'opposition (politique de confidentialité)
  components/LegalPage.astro   mise en page des pages légales
  lib/zaq-identity.ts          signature du jeton HS256 (serveur)
  lib/zaq-ids.ts               noms de cookies + validation (partagé, sans import Node)
  lib/conversation-cookie.ts   cookie conversationId « commune:id » (navigateur)
  lib/commune/                 sélecteur : code INSEE, index, recherche, contexte, requête, UI
  lib/pv/                      PV augmentés : format, conversion Markdown, lecture du stockage
  components/Records*.astro    modale « Comptes rendus » (liste + détail) ; scripts/records-modal.ts
  data/availability.ts         statut des communes (et EPCI disponibles) dans ChatVote
  data/generated/              index des communes généré au build (gitignoré)
  scripts/commune-switcher.ts  popover de recherche (navigateur)
  pages/index.astro            à la demande : chat, page « non disponible » ou 404
  pages/mentions-legales.astro, pages/politique-de-confidentialite.astro   pages légales statiques
  pages/404.astro              page 404 du site (prérendue, servie par l'adapter Node pour toute route inconnue)
  pages/communes-index.json.ts index de recherche, prérendu
  pages/robots.txt.ts, pages/sitemap.xml.ts   prérendus (voir « Référencement »)
  lib/seo.ts                   URL canoniques, titres, sitemap, robots.txt, JSON-LD
  pages/api/widget-identity.ts endpoint à la demande
  pages/api/pv/[commune]/[file].ts  PV augmenté (HTML converti ou PDF relayé), à la demande
scripts/
  build-communes-index.ts      pnpm build:data
  build-pv-index.ts            pnpm pv:index (validation + index.json par commune)
src/styles/
  tokens.css                   tokens Tandem adaptés (voir plus bas)
  fonts.css                    @font-face Manrope (fichiers locaux)
  base.css                     reset + styles globaux
data/communes/                 snapshot geo.api.gouv.fr (sha256 vérifié)
docs/
  zaq-styling-guideline.md     propriétés --zaq-widget-* (fourni par Zaq)
  migration-scaleway-caddy.md  notes de migration vers Scaleway / Caddy
public/
  fonts/                       Manrope .woff2 + licence OFL
  zaq-widget.css               thème du widget (propriétés --zaq-widget-*), servi tel quel, URL stable
  logo-chatvote.svg, tandem-logo.svg
  favicon.svg, favicon-96.png, apple-touch-icon.png
astro.config.mjs               adapter Node, schéma astro:env, options CSP-friendly
Dockerfile                     image du front (pnpm, Node 24, Debian)
deploy/base/Caddyfile          CSP et en-têtes par chemin (remplace vercel.json)
deploy/base/app.yaml, http-redirect.yaml, deploy/overlays/{staging,prod}   Deployment, Service, Ingress Kubernetes (Caddy en conteneur du même pod), kustomize
biome.json
.nvmrc
.env.example
```

## Layout

Colonne flex sur toute la hauteur d'écran. Le widget prend tout l'espace restant entre le header et le footer. Ordre : bandeau, header, widget, footer.

```css
body { min-height: 100dvh; display: flex; flex-direction: column; }
main { flex: 1; display: flex; min-height: 0; }
/* ZaqWidget : .stage { flex: 1 }  #iframe-zaq { flex: 1 }  #zaq-widget { flex: 1; width: 100%; border: 0 } */
```

- Utiliser **`dvh`**, pas `vh` (barre d'adresse mobile).
- La page ne défile pas : le chat gère son propre scroll dans l'iframe.
- Sur mobile, bandeau, header et footer doivent rester **compacts** pour laisser la hauteur au chat.
- L'iframe `#zaq-widget` est créée à l'exécution par `embed.js` : ses styles sont **globaux** (les styles scopés Astro ne la ciblent pas).

## Design : tokens

Base : `tokens.css` du site Tandem (design system Tandem v1), **adapté** :

1. **Thème sombre unique** : les valeurs de `[data-theme="dark"]` deviennent le `:root`, avec `color-scheme: dark`. Supprimer le thème clair et le mécanisme `data-theme`. Focus ring en orange.
2. **Mobile-first** : le fichier Tandem est en `max-width` (767 / 1023). Inverser : valeurs mobiles par défaut, puis `@media (min-width: 768px)` et `(min-width: 1024px)`. Valeurs identiques, seul le sens change.
3. **Police** : remplacer `var(--font-manrope)` (mécanisme `next/font`) par une déclaration `@font-face` directe sur les fichiers locaux.
4. Conserver les tokens non utilisés pour l'instant (`--container`, `--display-*`, etc.) : le header et le footer seront enrichis. Retirer seulement ce qui est lié au thème clair.
5. Noter en en-tête du fichier : « dérivé du design system Tandem v1 » + liste des écarts, pour resynchroniser plus tard.

Valeurs clés (sombre) :

- `--surface-100: #170742` (fond de page, aussi fond du footer Tandem)
- `--surface-200: #2b1850` (surfaces surélevées, bandeau)
- `--ink: #fbfbfb`, `--ink-secondary: rgba(251,251,251,0.62)`
- `--border: rgba(251,251,251,0.16)`
- `--brand-indigo: #381bf3`, `--brand-orange: #f2461a`
- Police : **Manrope**. Rayons : `--radius-full` pour boutons/pilules.
- `--header-height` : 52 px mobile, 64 px dès 768 px, 96 px dès 1024 px (Tandem : 64 / 96 ; réduit sur mobile pour laisser la hauteur au chat).

Le fond actuel de ChatVote (`#1a0645`) est quasi identique au navy Tandem : on unifie sur `#170742`.

Style cible = **mix Tandem (structure, typo, tokens) + ChatVote (logo, fond sombre, boutons en pilule)**.

### Polices

- Manrope, fichiers `.woff2` locaux (idéalement la version variable ; sinon graisses 400, 600, 700, 800).
- `font-display: swap` + `<link rel="preload">` sur la graisse principale.
- Inclure la licence OFL à côté des fichiers.

## Composants

### Bandeau (`AnnouncementBar`)

Fixe, non masquable, pas de bouton de fermeture :

- Texte d'information sur l'initiative (associative, open source, souveraine), accroche « Aidez-nous à aider la démocratie ! », bouton **Soutenir** (`PUBLIC_DONATE_URL`) et lien « En savoir plus » (`PUBLIC_MORE_URL`). Un lien vide masque le bouton correspondant.
- Fond `--surface-200`, filet `--border`, texte `--ink-secondary`.
- Responsive : **masqué sous 768 px** (gain de hauteur pour le chat) ; le bouton Soutenir (`DonateButton.astro`, partagé) passe alors dans le header. « par » est masqué sous 385 px pour lui faire de la place.

### Header (`Header`)

Logo ChatVote + « par » + logo Tandem (lien vers le site Tandem, `PUBLIC_LOGO_TANDEM_HREF`). Clic sur le logo ChatVote : `PUBLIC_LOGO_HREF`, **à définir** (vide = pas de lien). Contenu final à définir avec le porteur du projet.

### Footer (`Footer`)

Texte seul, sans logo (un logo pourra être ajouté à l'enrichissement) :

- Gauche : `© <année> TANDEM — Tech & Démocratie` ; droite : `Association loi 1901 · Saint-Saturnin`. Mention de version et de statut bêta.
- Fond `--surface-100`, filet `--border` en haut, texte `--ink-secondary`, petite taille (`--body-sm-*`).
- Mobile-first : sous 640 px, une seule ligne en 12 px (`©année TANDEM`, `Bêta 1.2`, liens légaux) et avertissement IA court (« Réponses générées par IA, à vérifier. ») ; textes complets et blocs côte à côte dès 640 px.
- Année du copyright : calculée au build.

### Accueil du widget (`ZaqWidget`)

Logo ChatVote en grand (taille relative à la hauteur de l'écran) et texte d'introduction, centrés dans la zone du chat, affichés derrière l'iframe transparente. Le widget Zaq les recouvre dès qu'on l'utilise : pas de logique de masquage.

## Points d'attention (côté Zaq, hors périmètre de ce repo)

- Ajouter nos origines (localhost, previews, domaine final) aux origines autorisées du widget.
- Le guide indique que Zaq vérifie que la conversation appartient au `user_id` (le cookie `conversationId` est modifiable par le visiteur) : à confirmer avec Zaq.
- Demander une **limitation de débit** par widget (notre endpoint est ouvert, voir « À trancher »).
- Obtenir les **valeurs réelles de `iss` et `aud`**, une **URL stable** (prod et preview) et la liste des paramètres de personnalisation du widget (couleurs, polices, taille de l'iframe).
- SEO : le contenu du widget n'est pas attribué à notre page (voir « Référencement »). Piste : rendre les PV augmentés indexables (une page par séance), à valider.

## Conventions de code

- Biome pour lint + format. `astro check` en CI pour les types.
- Composants Astro sans JS client, sauf le script `zaq-widget.ts`.
- Pas de dépendance ajoutée sans raison (le site doit rester minuscule) : le jeton est signé avec `node:crypto`, sans bibliothèque JWT.
- Le code importé côté navigateur ne doit **jamais** importer de module Node (`zaq-ids.ts` existe pour cela).
- Commits courts et atomiques.

## Démarrage (étapes)

1. Scaffolding : `pnpm create astro@latest` (Astro 7.x), TS strict, Biome, `.nvmrc`, `.env.example`, repo Git.
2. Tokens CSS, polices locales, layout de base, logos SVG locaux.
3. Bandeau, header, footer.
4. Widget Zaq : adapter Vercel, `/api/widget-identity`, `ZaqWidget` + `zaq-widget.ts`, variables d'environnement (avec tests unitaires du jeton et des cookies).
5. `vercel.json` (CSP, en-têtes), déploiement Vercel avec previews par branche.
6. Recette (ci-dessous).

## Critères de recette

- Le widget s'affiche, accepte une question, répond. Rechargement : le **même `userID`** est réutilisé et l'historique réapparaît.
- Le jeton est renouvelé sans perdre la conversation quand il expire (renouvellement par `embed.js`).
- **Sur une preview Vercel (avec la CSP)** : aucune requête ni erreur bloquée par la CSP dans la console ; l'onglet Réseau n'affiche aucune requête vers un domaine autre que le nôtre et celui de Zaq.
- Sélecteur : recherche (nom, INSEE, code postal), clavier, mobile 375 px, changement de commune puis reprise de conversation côté Zaq ; recette détaillée dans `docs/commune-selector-plan.md` §11 (historique Git).
- Notre domaine pose **exactement deux cookies** (`userID` HttpOnly + `conversationId`), avec les attributs prévus (`Secure`, `SameSite=Lax`, `Path=/`, durée voulue), plus `mtm_consent_removed` **seulement après une opposition** à la mesure d'audience, et **aucun** `localStorage`/`sessionStorage` dans notre origine.
- Matomo : après opposition (case décochée), plus aucune requête vers `matomo.php` ; recocher rétablit le suivi.
- `GET /api/widget-identity` depuis un autre site ou sans `Origin` ni `Sec-Fetch-Site: same-origin` : refusé (403).
- Aucune clé (`ZAQ_SIGNING_KEY`) dans le build client ni dans l'historique Git.
- Cookies bloqués par le navigateur : le site ne plante pas (le widget démarre une nouvelle conversation, sans erreur visible).
- PV augmentés : la liste et le détail s'affichent, PDF et PV officiel s'ouvrent ; stockage coupé ou `PV_BASE_URL` vide : la page reste utilisable et la modale affiche un message. Sur une preview Vercel, `/api/pv/…` répond (moteur Markdown natif bien embarqué).
- Pas de défilement parasite sur mobile (iOS Safari, Chrome Android) : le widget remplit exactement l'espace entre header et footer.
- Lighthouse et accessibilité corrects (contrastes, focus visible).
- `pnpm biome check`, `pnpm astro check`, `pnpm test` et le build passent sans erreur.

## À trancher plus tard

- **URL Zaq stable** (prod et preview) : l'URL ngrok est temporaire, et son hôte est autorisé dans la CSP (risque si ce sous-domaine est réattribué).
- Valeurs réelles de `ZAQ_ISSUER` / `ZAQ_AUDIENCE`.
- **Protection de l'endpoint** : limitation de débit (Vercel firewall ou en code) et plafond côté Zaq ; sans cela, n'importe quel script peut créer des utilisateurs et consommer du budget.
- Propriété des conversations côté Zaq (voir « Points d'attention »).
- Taille et position de l'iframe pilotables ? Personnalisation du style du widget (couleurs, polices) ?
- Confiance accordée au script tiers Zaq et analyse **RGPD/ePrivacy** : consentement, durée de vie des cookies, mentions légales, politique de confidentialité (avec la personne en charge du juridique).
- Durée de vie définitive des cookies, nom de la variable `PUBLIC_USER_ID_COOKIE_MAX_AGE` (elle couvre aussi `conversationId`).
- Vérifier si le widget lui-même écrit dans le stockage de notre origine.
- Vérifier la CSP sur une preview (`img-src`, `style-src`, `font-src`).
- Lien « Soutenir », « En savoir plus » et destination du clic sur le logo ChatVote.
- Contenu final du header, logo dans le footer, pages légales.
- Nom du repo et organisation Vercel ; domaine cible du site.
- Audit de sécurité interne : `SECURITY-AUDIT.md` (local, gitignoré).
- **PV augmentés** : clé d'écriture limitée pour l'équipe (IAM, droit `ObjectStorageObjectsWrite`) et envoi en ligne de commande ; `PV_BASE_URL` sur Vercel (preview et prod). Publication des PV au statut `relu par agent` ou seulement après `relu par une personne` ? Qui lance `pnpm pv:index` avant l'envoi ?
