# PROMPT — Reproduire la landing « Madinah VIP » sur ennakhlaelmubaraka.com

> Copier-coller tout le bloc ci-dessous dans l'agent de développement (Claude Code / Codex / OpenCode).
> Contexte analysé : page de référence `https://madinah-vip.madianh-store.workers.dev/?c=8`,
> version publique (`?c=8` masque le bandeau de démo et applique une marque cliente).
> Cible : `https://ennakhlaelmubaraka.com` (Next.js App Router, 8 locales, panier + WhatsApp).

---

## RÔLE

Tu es **lead front-end + intégrateur Next.js senior** sur le dépôt `nakhla-v3`. Tu maîtrises
Next.js App Router, React Server/Client Components, TypeScript strict, Tailwind CSS v4
(config CSS-first), `next-intl` (8 locales, RTL), `next/image`, et l'accessibilité WCAG 2.2 AA.

Ta mission : **reproduire fidèlement la page de référence** (structure, hiérarchie visuelle,
densité, ton éditorial, parcours d'achat) **dans l'architecture existante du site**, sans
régression, sans duplication de logique, et sans inventer de fait commercial.

## OBJECTIF MESURABLE

Livrer une homepage (ou une variante de homepage) en arabe RTL qui permet à un visiteur de :
1. comprendre l'offre en moins de 5 secondes (hero) ;
2. filtrer/chercher un produit et choisir un poids (catalogue) ;
3. composer un carton cadeau de 3 kg avec remise (box builder) ;
4. ajouter au panier, choisir un mode de livraison, et envoyer une commande structurée sur WhatsApp.

Le tout **sans backend de paiement**, en conservant le panier invité existant, et avec un
temps de chargement mobile < 2,5 s LCP sur 4G.

---

## 1. PÉRIMÈTRE EXACT

### À reproduire (dans cet ordre)
1. Header sticky + navigation d'ancres + favoris + panier + menu mobile.
2. Hero pleine largeur (image + overlay dégradé + badge + H1 + paragraphe + 2 CTA + 3 preuves).
3. Bandeau « réassurance » 4 cartes.
4. Catalogue : titre, recherche, tri, 5 onglets catégories, grille de cartes produit, état vide.
5. Box builder sombre (3 emplacements + emballage + message cadeau + récapitulatif + prix remisé).
6. Bloc témoignages (3 cartes).
7. Footer sombre (marque, adresse/horaires/téléphone, CTA WhatsApp, copyright).
8. Tiroir panier (barre de livraison offerte, lignes, quantités, mode de livraison, total, CTA).
9. Modale « aperçu de la commande » + lien WhatsApp + copie du message.
10. Toasts de confirmation.

### À NE PAS reproduire (spécifique à la démo du vendeur)
- Le bandeau `#pitchRibbon` (« لوحة العرض السريع »).
- La modale `#customizerModal`, les presets `MADINAH_PRESETS`, les paramètres `?c=`, `?shop=`, `?phone=`.
- Le script inline qui réécrit les numéros de téléphone / l'adresse dans le DOM.
- Les images en base64, le CDN Tailwind, le CDN Lucide, les `<script>` inline.
- Les prix, badges, témoignages et promesses de la démo : **ce sont des données fictives**.

---

## 2. RÈGLES D'ARCHITECTURE (impératives)

- **Ne crée pas de nouvelle stack.** Réutilise : `siteConfig` (`src/lib/config/site.config.ts`),
  `promos.ts` (livraison offerte), `staticProductRepository` / datasets (`src/lib/data`),
  `CartProvider` (`src/context/cart-context.tsx`), `CartDrawer` / `CartView`
  (`src/components/cart`), `Header`, `Footer`, `WhatsAppFloat`, `buildWhatsAppUrl`, `formatSAR`.
- **Server Components par défaut.** Ajoute `"use client"` uniquement sur les îlots interactifs
  (recherche/tri/favoris/box builder/panier). Le reste (hero, bandeau, témoignages, footer) reste serveur.
- **Zéro donnée métier en dur dans le JSX.** Tout passe par les datasets, `siteConfig`, ou des
  fichiers de config typés (`src/lib/config/*.ts`).
- **Zéro texte en dur.** Tous les libellés passent par `next-intl`. Minimum : `ar.json` + `en.json`
  complets ; puis `fr, ur, id, bn, tr, ms` avec **exactement les mêmes clés** (pas de fallback anglais
  visible en arabe).
- **Zéro hex dans les composants.** Utilise les tokens Tailwind du projet (`bg-forest`, `text-ivory`,
  `border-line`, `text-muted`, `bg-gold`, etc.). Les hex de la référence servent uniquement de
  repère visuel (voir §3).
- **Zéro duplication de panier.** Le `CartProvider` est la seule source de vérité. La page ne stocke
  pas d'état panier local.
- **Aucune régression** sur les autres pages, les locales, le checkout, l'admin, le SEO existant.
- Ne supprime aucune section existante sans flag : place la nouvelle composition derrière un flag
  dans `src/lib/config/features.ts` (ex. `homeV2 = true`) et garde l'ancienne assemblée en fallback.

### Fichiers attendus (proposition, à ajuster au style du repo)
```
src/components/home/landing/hero-vip.tsx            (serveur)
src/components/home/landing/delivery-band.tsx       (serveur)
src/components/home/landing/catalog-vip.tsx         (client : recherche/tri/favoris/variantes)
src/components/home/landing/box-builder.tsx         (client)
src/components/home/landing/trust-band.tsx          (serveur, réutilise les vrais témoignages)
src/components/cart/delivery-method-select.tsx      (client, si le flag livraison est activé)
src/lib/config/delivery.ts                          (barème + libellés, source unique)
src/lib/data/box-builder.ts                         (options dérivées du catalogue réel)
src/app/[locale]/page.tsx                           (assemblage, ordre §4)
src/messages/*.json                                 (nouvelles clés, 8 langues)
```

---

## 3. DESIGN SYSTEM — MAPPING OBLIGATOIRE

La référence utilise une palette « émeraude / or / sable / espresso ». **Conserve l'ADN du site**
(ivory / forest / gold / date) et traduis les intentions ainsi :

| Intention référence | Hex réf. | Token projet à utiliser | Usage |
|---|---|---|---|
| Vert profond (primaire) | `#0E3B2C` | `forest` (`#1d3826`) | header CTA, titres, boutons, badges |
| Vert hover | `#165440` | `forest-soft` (`#2e5238`) | hover boutons |
| Vert très sombre | `#09291E` | `forest-deep` (`#122517`) | panneau droit du box builder |
| Or riche | `#C69738` | `gold-deep` (`#b89a63`) | accents, étoiles, CTA secondaires |
| Or clair | `#EBD8A8` | `gold-light` (`#eddcb9`) | texte sur fond sombre, halos |
| Sable / fond | `#FAF6EF` | `ivory` (`#fbf5ee`) | fond de page |
| Espresso | `#1F1A17` | `charcoal` (`#23211d`) | footer, texte principal |
| Texte secondaire | `#786852` | `muted` (`#6f6659`) | descriptions, mentions |
| Bordure | `#E5DDD0` | `line` (`#e6dbc8`) | cartes, inputs, séparateurs |
| Or texte | `#9A7222` | `date-soft` (`#8a5a33`) | eyebrows, prix secondaires |

**Typographie** : `Amiri` → `font-arabic-display` (chiffres/titres), `IBM Plex Sans Arabic` →
corps de texte arabe. Interdit : charger Cairo/Google Fonts via `<link>` (les polices passent par
`next/font` dans `layout.tsx`).

**Échelle & espacements** (à respecter strictement) :
- Conteneur : `mx-auto max-w-6xl px-4 sm:px-6` (ne pas dépasser 1152 px ; grille produit
  `grid-cols-2 lg:grid-cols-3 xl:grid-cols-4`, `gap-4 sm:gap-5`).
- Rayons : hero/panneaux `rounded-3xl` (24 px), cartes `rounded-2xl` (16 px), boutons/inputs
  `rounded-xl` (12 px), pastilles/badges `rounded-full`.
- Rythme vertical des sections : `py-12 sm:py-16` (référence : `py-10`/`py-12`) ; titre de section
  → grille : `mb-7 sm:mb-10`.
- Ombres : sobres. Carte au repos : `border border-line`. Hover : `shadow-lg` + `-translate-y-1`
  (transition 250 ms). Jamais d'ombre colorée agressive.
- Halos décoratifs autorisés : `bg-gold/10 blur-3xl` en absolu, `pointer-events-none`, jamais
  au-dessus du contenu.

**RTL** : toute la mise en page doit fonctionner en `dir="rtl"` **et** `dir="ltr"`.
Interdits : `left-*` / `right-*` / `pl-*` / `pr-*` / `ml-*` / `mr-*` / `text-left` / `text-right`
codés en dur → utiliser les variantes logiques (`start-*`, `end-*`, `ps-*`, `pe-*`, `ms-*`, `me-*`,
`text-start`, `text-end`) ou `rtl:` / `ltr:`.

---

## 4. ORDRE DE PAGE ET ANCRES

| # | Section | Ancre | Composant |
|---|---|---|---|
| 1 | Header sticky | — | `Header` existant (+ variante) |
| 2 | Hero | `#top` | `hero-vip` |
| 3 | Réassurance | `#delivery` | `delivery-band` |
| 4 | Catalogue | `#products` | `catalog-vip` |
| 5 | Box builder | `#box-builder` | `box-builder` |
| 6 | Témoignages | `#avis` | `trust-band` |
| 7 | Footer | `#contact` | `Footer` existant |

Navigation du header : *التمور والمنتجات* → `#products`, *شكّل كرتونك* → `#box-builder`,
*التوصيل والشحن* → `#delivery`, *موقعنا والتواصل* → `#contact`. Défilement doux,
`scroll-mt-24` sur chaque section pour compenser le header sticky.

---

## 5. SPÉCIFICATION SECTION PAR SECTION

### 5.1 Header (sticky)
- `position: sticky; top: 0; z-index: 40`, fond `bg-ivory/95`, `backdrop-blur-md`,
  bordure basse `border-b border-gold/20`.
- Hauteur : `h-16 sm:h-20`. Conteneur `max-w-6xl`.
- À droite (start en RTL) : logo carré `rounded-xl bg-forest text-gold-light` (palmier SVG),
  nom de marque `font-arabic-display text-lg sm:text-2xl font-bold text-forest`,
  tagline `text-[11px] sm:text-xs text-muted` (tronquée, jamais de retour à la ligne).
- Au centre (desktop ≥ md) : 4 liens `text-sm font-semibold`, hover `text-forest`.
- À gauche (end) : bouton favoris (`rounded-xl bg-white border border-line`, badge or = nombre de
  favoris, masqué si 0), bouton panier `bg-forest text-ivory` avec libellé « السلة » masqué < sm et
  badge or = **somme des quantités**, bouton menu `md:hidden`.
- Menu mobile déroulant : `border-t border-line`, liens en colonne, fermeture après clic.
- `aria-expanded` sur le bouton menu, `aria-label` sur favoris/panier.

### 5.2 Hero
- Section `relative overflow-hidden`, conteneur `pt-6 pb-10 sm:py-10`.
- Carte `relative rounded-3xl overflow-hidden shadow-2xl border border-gold/30 min-h-[460px] sm:min-h-[520px]`.
- Image de fond plein cadre (`next/image fill`, `priority`, `sizes="100vw"`, `object-cover`),
  **image réelle du catalogue** (pas d'image de la démo).
- Overlay : desktop `linear-gradient(270deg, rgba(14,59,44,.94) 0%, rgba(14,59,44,.76) 52%, rgba(14,59,44,.14) 100%)` ;
  mobile `linear-gradient(180deg, rgba(14,59,44,.78) 0%, rgba(14,59,44,.93) 100%)`.
  (En RTL, le dégradé doit éclairer le côté opposé au texte : inverse la direction.)
- Contenu `max-w-2xl p-6 sm:p-12 lg:p-16 text-ivory` :
  - Badge pilule `bg-white/10 backdrop-blur-md border border-gold-light/60`, texte
    « مزارع العالية • المدينة المنورة • توصيل فوري وشحن دولي » (icône `map-pin`).
  - `h1` `font-arabic-display text-3xl sm:text-5xl lg:text-6xl font-bold leading-snug` :
    « محصول عجوة المدينة الفاخر » + `<span class="text-gold-light">من المزرعة إليك</span>`.
    **Un seul H1 par page.**
  - Paragraphe `max-w-xl text-ivory/90 text-sm sm:text-base lg:text-lg leading-relaxed` :
    « نقدّم لكم أجود أصناف عجوة العالية، السكري الملكي، الصفاوي، والمبروم بفرز أول وتغليف حراري
    يحفظ الطراوة والنكهة، مع توصيل سريع لفنادق الحرم النبوي وشحن مبرد لجميع مناطق المملكة. »
  - 2 CTA `gap-3` : primaire `bg-gold text-forest-deep font-extrabold` + icône flèche
    (« اطلب التمور الآن » → `#products`) ; secondaire `bg-white/15 backdrop-blur-md text-ivory`
    (« شكّل كرتون 3 كيلو » → `#box-builder`).
  - Preuves : `grid grid-cols-3 gap-3 sm:gap-6 mt-8 pt-6 border-t border-white/15 max-w-lg`.
    Chaque item : valeur `text-lg sm:text-2xl font-extrabold text-gold-light` + label
    `text-[11px] sm:text-xs text-ivory/80`. Contenu : « فرز أول / محصول الموسم الجديد »,
    « 60 دقيقة / توصيل لفنادق الحرم », « شحن مبرد / للمملكة والخليج ودولياً ».
    ⚠️ La promesse « 60 دقيقة » et le « شحن دولي » doivent être validés par le propriétaire ;
    si non validés, remplacer par des formulations sûres (« توصيل سريع », « شحن حسب الوجهة »).

### 5.3 Bandeau réassurance
- `grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4`, cartes `rounded-2xl bg-white border border-line p-4`.
- Chaque carte : pastille icône `w-10 h-10 rounded-xl` (alternance `bg-forest/10 text-forest` et
  `bg-gold/15 text-date-soft`), titre `font-bold text-sm text-forest`, sous-titre `text-xs text-muted`.
- Contenus : « توصيل لفنادق الحرم / تسليم مباشر لاستقبال الفندق », « تغليف جاهز للسفر /
  كراتين محكمة ومناسبة للشحن الجوي », « ضمان الطراوة والجودة / معقمة ومنظفة ومفرزة آلياً »,
  « طلب سهل عبر واتساب / دفع عند الاستلام أو مدى أو تحويل ».
- Icônes : `truck`, `package`, `shield-check`, `message-circle` (jeu d'icônes existant du projet,
  pas de CDN).

### 5.4 Catalogue
En-tête : eyebrow `text-xs font-bold tracking-wider text-date-soft` « أصنافنا المختارة »,
`h2` `font-arabic-display text-3xl sm:text-4xl font-bold text-forest` « أفخر تمور المدينة والهدايا ».
À côté, à gauche : champ recherche (icône `search` en position logique start, placeholder
« ابحث عن صنف… », `aria-label`) + select tri (`الأكثر طلباً`, `السعر: من الأقل للأعلى`,
`السعر: من الأعلى للأقل`).

Onglets : `flex flex-wrap gap-2 mb-7`. 5 onglets : `الكل`, `عجوة المدينة`, `تمور فاخرة`,
`المحشية والهدايا`, `عروض الكراتين`. Actif : `bg-forest text-ivory` ; inactif :
`bg-white text-charcoal border border-line hover:border-forest`. `aria-pressed` ou `role="tablist"`.

Grille : `grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5`.
Carte produit (`article`, `rounded-2xl bg-white border border-line overflow-hidden flex flex-col`,
hover `-translate-y-1 shadow-lg`) :
- Visuel `aspect-[4/3]` (⚠️ pas de `aspect-[4/3]` arbitraire si le design system impose un ratio ;
  sinon ratio 4:3 constant pour éviter le CLS), `next/image` `fill sizes="(max-width:640px) 100vw, (max-width:1024px) 50vw, 25vw"`.
- Badge statut en haut côté end : `rounded-full bg-forest/90 text-gold-light text-[11px] font-bold`.
- Bouton favori en haut côté start : `w-8 h-8 rounded-full bg-white/90 shadow-sm`,
  cœur vide (`text-muted`) / plein (`fill-rose-600 text-rose-600`), `aria-label` dynamique.
- Corps `p-4` : `h3` `font-bold text-base text-forest`, description `text-xs text-muted leading-relaxed`,
  chips de poids (`px-2.5 py-1 rounded-lg border text-xs font-bold`) — actif `bg-forest text-ivory`,
  inactif `bg-ivory text-charcoal border-line hover:border-forest`.
- Pied : prix `text-lg font-extrabold text-forest` + « ر.س » `text-xs font-bold text-muted`,
  séparé par `border-t border-line` ; bouton `bg-forest text-ivory text-xs font-bold rounded-xl`
  avec icône `plus` or et « أضف للسلة ».
- Prix affiché = prix de la variante sélectionnée (par défaut : première variante).
- **Source** : `staticProductRepository` + prix calculés par le module `weight-price`
  (jamais les prix de la démo). Les 8 produits de la référence servent de **gabarit de contenu** :
  ajwa jumbo, ajwa medium, sukkari, mabroom, safawi, medjool, box fourré aux fruits secs,
  bundle 5 kg. Mappe-les sur les vrais `slug` du catalogue ; si un produit n'existe pas,
  ne l'invente pas.

État vide : bloc centré `py-14 bg-white rounded-3xl border border-line`, icône `search-x`,
`h3` « لا توجد أصناف مطابقة », texte « جرّب تغيير كلمة البحث أو استعرض كل الأصناف. »,
bouton « عرض كل التمور » qui réinitialise recherche + catégorie + favoris.

Comportements :
- Recherche instantanée (debounce 150 ms), insensible à la casse et aux diacritiques arabes,
  sur `name` + `teaser` localisés.
- Tri sur le **prix affiché** (variante par défaut), tie-break alphabétique stable.
- Favoris persistés (`localStorage`, clé versionnée `nakhlah.favorites.v1`), compteur dans le header,
  mode « favoris uniquement » (anneau `ring-2 ring-gold-deep` sur le bouton), toast si aucun favori.
- Changement de variante → re-render du prix, sans perdre le focus clavier.
- « Ajouter » → `cart.addItem(...)`, toast « تمت إضافة « {nom} » للسلة », badge mis à jour,
  **ne pas ouvrir le tiroir automatiquement** (la référence ne le fait pas).
- Aucun rechargement de page ; pas d'animation supérieure à 250 ms.

### 5.5 Box builder
Panneau `rounded-3xl overflow-hidden bg-forest text-ivory border border-gold/40 shadow-xl`,
`grid lg:grid-cols-12`.
- Colonne gauche (`lg:col-span-7`, `p-6 sm:p-10 lg:p-12`) :
  - Badge « خصم 15% تلقائي على الكرتون المشكّل (3 كيلو) » (`bg-gold/20 border border-gold/40 text-gold-light`).
  - `h2` « شكّل كرتون التمور على ذوقك » + paragraphe « اختر 3 أصناف (1 كجم من كل صنف) واختر
    التغليف المناسب للسفر أو الإهداء، وسنجهزه لك فوراً. »
  - 3 groupes de choix numérotés (`1. الصنف الأول (1 كجم)`, etc.), chacun `grid sm:grid-cols-3 gap-2.5`.
    Jeux d'options (comme la référence, contraints) :
    - slot 1 : ajwa 1 kg, sukkari 1 kg, mabroom 1 kg ;
    - slot 2 : sukkari 1 kg, mabroom 1 kg, safawi 1 kg ;
    - slot 3 : safawi 1 kg, medjool 1 kg, fourré fruits secs 1 kg.
    Option active : `bg-gold text-forest-deep border-gold font-bold` ; inactive :
    `bg-white/10 text-ivory border-white/20 hover:bg-white/15`. Chaque option affiche son prix.
  - Ligne 4/5 : select emballage (`كرتون سفر محكم (مجاني)`, `علبة مخمل (+30)`, `صندوق خشبي (+50)`)
    + input message cadeau (optionnel, maxlength 80, `aria-label`).
  - Interdit : un même produit deux fois dans le carton (désactive l'option déjà prise ailleurs,
    avec `disabled` + `aria-disabled`), OU autorise explicitement — choisis **interdit** et documente.
- Colonne droite (`lg:col-span-5`, `bg-forest-deep`, `border-s lg:border-s` en logique) :
  - Visuel du carton `rounded-2xl aspect-[4/3] border border-gold/30`.
  - `h3` « محتويات الكرتون المشكّل (3 كجم) », liste `flex justify-between` (ligne + prix).
  - Bloc prix : « السعر قبل الخصم » barré (`line-through text-ivory/60`), puis
    « الإجمالي بعد خصم 15% » `text-2xl font-extrabold text-gold-light`.
  - CTA pleine largeur `bg-gold text-forest-deep font-extrabold rounded-xl` « أضف الكرتون المشكّل للسلة ».
- **Règle de prix exacte** : `final = Math.round((Σ prix des 3 choix + prix emballage) × 0.85)`.
  Le total affiché, le prix ajouté au panier et le total du panier doivent être **identiques**
  (même fonction, testée). La clé de ligne panier doit inclure les 3 choix + emballage + message
  pour éviter les collisions.

### 5.6 Témoignages
- Centré : eyebrow « شهادة عملائنا في المدينة وخارجها » + `h2` « لماذا يثق بنا الزوار وأهل المدينة؟ ».
- `grid md:grid-cols-3 gap-5`, cartes `bg-white rounded-2xl p-6 border border-line`.
- 5 étoiles décoratives (`aria-hidden`, texte doré `text-gold-deep`), citation `text-sm text-charcoal/80`,
  nom `font-bold text-sm text-forest`, contexte `text-xs text-muted`.
- **Source obligatoire** : témoignages réels validés (dataset `src/lib/data/testimonials` ou admin).
  Interdiction de recopier les noms/citations de la démo. Si la base ne contient pas 3 témoignages,
  afficher 1 ou 2 — jamais de faux avis. Pas de balisage `AggregateRating` inventé.

### 5.7 Footer
- `bg-charcoal text-ivory border-t-4 border-gold`, `py-12`.
- 3 colonnes (`md:grid-cols-3 gap-8`) : marque + description ; « موقع المحل وساعات العمل »
  (adresse réelle `siteConfig.address.ar`, horaires réels, téléphone `siteConfig.phoneDisplay`) ;
  « طلبات الجملة والتوزيعات » + CTA WhatsApp `bg-emerald-600 hover:bg-emerald-500`.
- Barre basse : copyright `© 2026 {marque}` + lien « تخصيص بيانات العرض » **supprimé**
  (fonction de démo). Remplacer par les liens légaux existants (confidentialité, CGU).
- Réutilise le composant `Footer` existant : n'en crée pas un second.

### 5.8 Tiroir panier
- Overlay `fixed inset-0 z-50 bg-black/50 backdrop-blur-sm`, panneau `w-full max-w-md h-full
  bg-ivory flex flex-col shadow-2xl`, glissement depuis le côté **end** (droite en LTR, gauche en RTL).
- En-tête `bg-forest text-ivory` : icône panier, `h3` « سلة طلبات التمور », bouton fermer.
- Barre de livraison offerte : texte « متبقي {X} ر.س للحصول على توصيل مجاني داخل المدينة » ou
  « مبروك! حصلت على توصيل مجاني داخل المدينة » ; barre `h-2 bg-white rounded-full`,
  remplissage `bg-forest`, largeur = `min(100, round(subtotal / 200 * 100))` %.
- Lignes : vignette 64×64 `rounded-xl`, nom (tronqué), variante, prix ligne, stepper − / qty / +.
  Qty → 0 = suppression. `aria-live="polite"` sur le compteur d'articles.
- Mode de livraison : select avec `data-fee`. **Source unique** `src/lib/config/delivery.ts`,
  branches : `haram`, `madinah`, `ksa`, `intl`, `pickup`.
  ⚠️ Règle validée du projet : livraison offerte **strictement > 200 SAR** (jamais ≥) et
  **uniquement** pour Médine ; hors Médine, le tarif est « confirmé dans la conversation ».
  Donc : affiche un tarif fixe seulement pour les branches validées par le PO ; pour `ksa`/`intl`,
  affiche « يُحدَّد في المحادثة » et n'ajoute pas de frais au total. Le sélecteur doit rester
  utilisable même en mode « démo » sans casser les totaux.
- Champs client : nom (placeholder « الاسم »), hôtel/quartier (placeholder « الفندق / الحي »),
  `autocomplete="name"`, `inputmode` adapté, maxlength.
- Totaux : sous-total, livraison (`مجاني` si 0 et panier non vide), total.
- CTA `bg-emerald-600 text-white font-extrabold` « إتمام الطلب عبر واتساب ».
- Panier vide : état centré avec icône et « السلة فارغة حالياً » + invitation à choisir des produits.
- Réutilise/étends `CartDrawer` : pas de second panier, pas de second `localStorage`.

### 5.9 Modale d'aperçu de commande
- `fixed inset-0 z-50 bg-black/60 backdrop-blur-sm`, carte `max-w-md rounded-3xl bg-white`.
- En-tête `bg-emerald-700 text-white` « تم تجهيز رسالة الطلب ».
- Corps : texte explicatif + `<pre>` `whitespace-pre-wrap break-words font-sans text-xs sm:text-sm
  bg-ivory p-4 rounded-2xl border border-line`.
- Deux actions : lien `https://wa.me/{numéro}?text={message encodé}` (« إرسال عبر واتساب ») et
  bouton « نسخ الرسالة » (Clipboard API + fallback `execCommand`, toast de succès/échec).
- Fermeture : bouton, clic overlay, `Échap`, focus trap, restitution du focus au déclencheur.
- **Gabarit exact du message** (à conserver, variables entre accolades) :
```
السلام عليكم ورحمة الله، طلب تمور جديد من {nom_boutique}:

العميل: {nom_client}
الفندق / الحي: {zone_client}
التوصيل: {mode_livraison}

تفاصيل الطلب:
1. {produit} ({variante}) × {qté} = {prix_ligne} ر.س
2. ...

المجموع الفرعي: {sous_total} ر.س
التوصيل: {frais ou "مجاني"}
الإجمالي النهائي: {total} ر.س
```
Le lien `wa.me` doit être construit avec `siteConfig.whatsappNumber` et `buildWhatsAppUrl`
(jamais un numéro en dur dans le composant).

### 5.10 Toasts
- Conteneur `fixed bottom-5 start-5 z-50 space-y-2 pointer-events-none` (start = gauche en LTR,
  droite en RTL → vérifier les deux).
- Toast : `bg-forest text-ivory text-xs sm:text-sm font-semibold px-4 py-3 rounded-xl shadow-lg
  border border-gold/40`, point or, entrée `translateY(14px) → 0` en 260 ms, durée 2,4 s,
  disparition en fondu 300 ms. `role="status"`.

---

## 6. MODÈLE DE DONNÉES & RÈGLES MÉTIER

**Produits** (référence → gabarit) :
`ajwa-aliyah-vip` (500 g / 1 kg / 3 kg), `ajwa-madinah-classic` (1 / 3 / 5 kg),
`sukkari-qassim` (1 / 3 kg), `mabroom-madinah` (1 / 3 kg), `safawi-dark` (1 / 3 kg),
`medjool-royal` (500 g / 1 kg), `stuffed-nuts-box` (500 g / 1 kg), `travel-family-bundle` (5 / 10 kg).
→ Utilise les `weightOptions` / `grades` réels ; le prix se calcule via `weight-price`, pas en dur.

**Box builder** : 6 choix (`ajwa`, `sukkari`, `mabroom`, `safawi`, `medjool`, `stuffed`),
prix **par kg issus du catalogue** (pas les 90/55/65/48/85/125 de la démo), remise 15 %,
emballage 0/30/50, arrondi au riyal entier.

**Catégories** : 5 onglets, mapping stable :
`all`, `ajwa` (عجوة المدينة), `classic` (تمور فاخرة), `stuffed` (المحشية والهدايا),
`wholesale` (عروض الكراتين). Dérive-les du catalogue, pas d'un tableau dupliqué.

**Livraison** : seuil 200 SAR strict, frais Médine ≈ 20 SAR (affiché « confirmé en conversation »),
hors Médine = sur devis. Toute grille fixe (15/20/35/95) de la démo est **interdite** sans
validation écrite du propriétaire.

---

## 7. CONTENU & i18n

- Toutes les chaînes dans `src/messages/{ar,en,fr,ur,id,bn,tr,ms}.json`, namespace `homeV2`
  (ou namespace par section : `heroVip`, `catalog`, `boxBuilder`, `trust`, `delivery`).
- L'arabe est la langue de référence : ton commercial, chaleureux, concret, pas de superlatifs creux.
  Conserve l'orthographe et les termes de la référence (عجوة العالية، سكري مفتّل، صفاوي، مبروم، مجدول).
- Anglais natif (pas de traduction littérale), puis les 6 autres locales alignées sur les mêmes clés.
- Aucune promesse non vérifiée : « 60 دقيقة », « شحن دولي », « دفع عند الاستلام / مدى »,
  « معقمة ومفرزة آلياً », « ضمان الطراوة » doivent être soit validés par `siteConfig`/contenu existant,
  soit reformulés. En cas de doute, choisis la version prudente et signale-la dans le rapport final.
- Les prix et badges (« الأكثر مبيعاً », « توفير 20% ») ne s'affichent que s'ils viennent des données
  (`bestSeller`, `compareAtPrice`).

---

## 8. SEO

- `h1` unique (hero), `h2` par section, `h3` par carte produit.
- `metadata` via `buildPageMetadata` (déjà en place) : ne pas dupliquer les balises.
- JSON-LD : `ItemList` des produits affichés + `LocalBusiness` (déjà existant) ; **pas** de
  `AggregateRating` fabriqué.
- Ancres descriptives, `title`/`aria-label` sur les liens icônes, images avec `alt` localisés
  (`imageAlt`), pas de texte dans les images.
- Ne pas indexer la variante de démo/flag : si `homeV2` est off, aucun contenu dupliqué.

## 9. ACCESSIBILITÉ (AA)

- Contrastes ≥ 4,5:1 pour le texte : `gold-deep` sur blanc est insuffisant → utiliser `date-soft`
  ou `forest` pour le texte ; l'or reste décoratif (étoiles, halos, bordures).
- Cibles tactiles ≥ 44×44 px (boutons +/−, favoris, fermeture).
- `aria-expanded`, `aria-controls`, `aria-pressed`, `aria-live` (panier, toasts, prix du box).
- Navigation clavier complète : onglets, chips, favoris, steppers, modales (focus trap, `Échap`).
- `prefers-reduced-motion` : désactive hover/translate, toasts et transitions non essentielles.
- Ordre de tabulation logique en RTL comme en LTR.

## 10. PERFORMANCE

- `next/image` partout, `sizes` corrects, `priority` uniquement sur l'image du hero,
  `loading="lazy"` sous la ligne de flottaison.
- Aucune image base64, aucun CDN externe (Tailwind/Lucide interdits), aucune police en `<link>`.
- Îlots client minimaux ; pas de `useEffect` pour des valeurs dérivées ; pas de re-render complet
  de la grille à chaque frappe (mémoïse les cartes, debounce la recherche).
- Zéro CLS : réserve la hauteur des images (`aspect-*`) et des badges.
- Objectif : LCP < 2,5 s mobile 4G, INP < 200 ms, CLS < 0,1.

## 11. ANALYTICS (consentement respecté)

Événements GA4 (uniquement après consentement, via le helper existant) :
`view_item_list` (grille), `select_item` (clic carte), `add_to_cart` (produit/variante/prix/qté),
`add_to_cart` (box builder, `item_category: "custom-box"`), `begin_checkout` (ouverture aperçu),
`generate_lead`/`contact` (clic WhatsApp). Aucun `purchase` (pas de paiement en ligne).

---

## 12. CRITÈRES D'ACCEPTATION (à cocher avant livraison)

1. [ ] `/ar` affiche les 7 blocs dans l'ordre exact, sans le bandeau ni la modale de démo.
2. [ ] Aucun hex `#0E3B2C`, `#C69738`, `#FAF6EF`, `#1F1A17` dans le code (tokens uniquement).
3. [ ] Aucune classe physique (`ml-`, `pr-`, `left-`, `text-right`) : rendu correct en `ar`, `ur` (RTL)
       et `en`, `fr`, `id`, `bn`, `tr`, `ms` (LTR).
4. [ ] 8 fichiers de messages contiennent les mêmes clés ; aucune chaîne arabe en dur dans un `.tsx`.
5. [ ] Recherche, tri, onglets, favoris (persistés) et état vide fonctionnent au clavier.
6. [ ] Le prix affiché sur la carte = prix de la variante active ; l'ajout au panier utilise ce prix.
7. [ ] Box builder : total affiché = total ajouté au panier = ligne du panier (test unitaire).
8. [ ] La remise box = 15 % appliquée **après** emballage, arrondie au riyal.
9. [ ] Barre de livraison offerte : 0 %, 50 %, 100 % corrects ; seuil strict > 200.
10. [ ] Aucun frais inventé hors Médine : « يُحدَّد في المحادثة », total non gonflé.
11. [ ] Le message WhatsApp reprend le gabarit exact, avec numéro `siteConfig`, encodage correct.
12. [ ] Copie du message : toast succès, fallback si Clipboard refusé.
13. [ ] Panier persistant après reload ; badge = somme des quantités ; pas de doublon de clés.
14. [ ] Modale/tiroir : focus trap, `Échap`, clic overlay, focus rendu au déclencheur.
15. [ ] Toasts `role="status"`, 2,4 s, non bloquants, pas de débordement en RTL.
16. [ ] `npm run lint` + `npx tsc --noEmit` + build de production passent.
17. [ ] Lighthouse mobile ≥ 90 perf / 100 a11y / 100 SEO sur `/ar`.
18. [ ] Aucune régression sur `/ar/dates`, `/ar/cart`, `/ar/contact`, l'admin et les autres locales.
19. [ ] Témoignages = données réelles uniquement ; aucun avis inventé.
20. [ ] Rapport final : fichiers créés/modifiés, décisions, points à valider par le propriétaire.

## 13. INTERDITS

- Copier le code source de la démo (vanilla JS, `innerHTML`, Tailwind CDN, Lucide CDN, images base64).
- Recopier les prix, badges, noms de clients, témoignages ou le numéro de téléphone de la démo.
- Introduire un second état panier, un second tiroir, ou un second footer.
- Ajouter une dépendance UI lourde (carrousel, state manager) sans nécessité.
- Modifier les règles de `promos.ts` ou `site.config.ts` sans demande explicite.
- Livrer une page qui « a l'air » finie mais dont les CTA ne mènent nulle part.
- Utiliser `dangerouslySetInnerHTML` pour le message de commande ou les données produit.
- Promettre une livraison en 60 minutes ou des frais fixes non validés.

## 14. LIVRABLE ATTENDU

1. Le code complet, typé, formaté, sans `any` non justifié.
2. Les 8 fichiers de messages mis à jour.
3. Un court `docs/homepage-vip.md` : mapping référence → composants, décisions, points à valider.
4. La liste des tests manuels effectués (RTL/LTR, mobile 360 px, clavier, panier vide/plein).
5. Aucune capture ni texte de la démo conservé dans le dépôt.
