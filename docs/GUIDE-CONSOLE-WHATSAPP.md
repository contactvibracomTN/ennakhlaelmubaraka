# Guide Console WhatsApp — Nakhla (النخلة المباركة)

**Version :** 1.0 — 12 décembre 2026
**Public :** commercial de la boutique + conseiller
**Console :** `/admin/conseiller` — configuration validée (L2 direct, mode `escalade`, canal console + push)

---

## 1. Accéder à la console

### Aujourd'hui (tests)
- Le serveur de développement tourne : **http://localhost:3100/admin/conseiller**

### En ligne (production)
1. L'URL est **https://ennakhlaelmubaraka.com/admin/conseiller** — la page est privée, non indexée.
2. Le site doit être redéployé avec les nouvelles variables d'environnement (voir §2).
   Déploiement : bouton **Déployer** dans `/admin/deploy`, ou un push git (Vercel suit la branche).
3. Dans Vercel → Settings → Environment Variables, ajouter (Production ET Preview) :
   `CONSOLE_PIN_COMMERCIAL`, `CONSOLE_PIN_CONSEILLER`, `NAKHLA_WEBHOOK_URL`,
   `NAKHLA_WEBHOOK_SECRET`, `WA_N8N_OWNER_URL`, `DATABASE_URL` (déjà présent).

### Installation sur le téléphone (PWA, 30 secondes)
1. Ouvrir l'URL dans **Chrome** (Android) ou **Safari** (iOS 16.4+).
2. Menu → **« Ajouter à l'écran d'accueil »** → icône, plein écran : c'est une app.
3. Entrer le **PIN** une fois ; la session tient **30 jours**.

### Ce qu'on y trouve
- **Boîte de réception** avec filtres : *À traiter*, *Commandes*, *Exceptions*, *IA*, *Tous*
  (rafraîchissement auto toutes les 15 s ; badges `IA auto`, `Conseiller`, état, commande).
- **Conversation** : messages du client dans sa langue + traduction arabe, réponses
  sortantes marquées `🤖 IA auto` ou `👤 Vous`, bandeau **fenêtre 24 h**,
  composeur arabe (RTL), boutons **✋ Prendre la main** / **🤖 Rendre à l'IA**,
  boutons de suivi de commande (**Paiement reçu → Préparé → Expédié → Livré**).

> L'IA répond seule au routine (prix officiels, disponibilité, commande, adresse,
> instructions de paiement, relances). La console ne reçoit que les **commandes à
> traiter** et les **exceptions** — le routine n'y génère aucune notification.

---

## 2. Les PINs de chaque rôle

Dans `nakhla-v3\.env.local` :

| Rôle | Variable d'environnement | PIN actuel |
|---|---|---|
| **Commercial** (boutique) | `CONSOLE_PIN_COMMERCIAL` | `637876` |
| **Conseiller** | `CONSOLE_PIN_CONSEILLER` | `609129` |

- **Un PIN = un rôle** : le commercial voit et fait tout ; le conseiller traite les
  commandes et les exceptions. L'accès est **indépendant du numéro WhatsApp**
  (choix assumé) — le journal d'audit enregistre les actions par rôle.
- **Changer un PIN** : éditer la ligne dans `.env.local` (local) ou dans Vercel
  (prod) puis redéployer. Le nouveau PIN bloque immédiatement les nouvelles
  connexions avec l'ancien.
- **Révocation totale** (toutes les sessions ouvertes) : changer aussi
  `ADMIN_SECRET` → tous les cookies deviennent invalides instantanément.
- **Anti-brute force** : 5 essais par IP toutes les 10 minutes, puis blocage.

---

## 3. Tests réels avec le +216 25 924 530

Ce numéro est déjà enregistré comme destinataire de test : il joue le rôle du
**client** pendant les essais.

### Procédure
1. Depuis le téléphone `+216 25 924 530`, écrire au numéro boutique
   **`+966 59 610 1097`** (WhatsApp normal, n'importe quelle langue).
2. Le message arrive sur n8n en quelques secondes ; l'IA décide et répond.
   *Aujourd'hui* la réponse part du numéro de test — après la **bascule prod**,
   elle partira du `+966 59 610 1097`.
3. Observer la console (boîte + conversation) et, si besoin, les exécutions
   dans l'interface n8n.

### Scénarios à tester, dans l'ordre

| Vous écrivez (depuis +216…) | Ce qui doit se passer | Console |
|---|---|---|
| « Combien pour 3 kg de sukkari ? » | Réponse IA **seule**, dans votre langue, prix officiel | Badge `IA auto` — rien à faire |
| « OK je confirme 3 kg, adresse : … » | Confirmation auto + instructions de paiement | File **Commandes** + fiche au conseiller |
| « Tu peux faire 40 SAR ? » | **Aucun** envoi automatique (l'IA ne négocie pas) | File **Exceptions** (✋ à valider) |
| « Les dattes sont abîmées » | Exception → humain immédiatement | File **Exceptions** (⚠️) |
| Bouton **✋** puis nouveau message | L'IA se tait ; chaque message part en fiche | Badge `Conseiller` |
| Réponse dans le composeur (AR) | Traduite dans la langue du client + envoyée | Bulle `👤 Vous` |
| Bouton **🤖 Rendre à l'IA** | L'IA reprend la main sur le routine | Badge `IA auto` |

### Points d'attention
- De **vrais leads écrivent déjà** au `+966…`. Tant que la bascule prod n'est pas
  faite, leurs réponses automatiques échouent (le numéro de test ne peut écrire
  qu'à 5 destinataires) → le **repli fiche-humain** les rattrape proprement.
- La **bascule prod** (script `scripts/switch-wa-prod.mjs`) débloque les vrais
  clients. Prérequis : vérifier le `+966 59 610 1097` dans le Gestionnaire
  WhatsApp (statut actuel : `NOT_VERIFIED`).

---

## 4. Changer de numéro quand vous le voulez

Deux numéros différents, deux réglages :

### a. Numéro du conseiller (destinataire des fiches)
- **Dans l'interface n8n** : workflow *Nakhla — WA Entrant* → nœud
  **`Config conseiller (test)`** → champ `advisor_numbers`
  (plusieurs numéros séparés par des virgules). Effet immédiat.
- **En ligne de commande** : `node scripts/switch-wa-prod.mjs --apply --advisor=21625924530`
  (sans `--apply`, le script montre seulement ce qu'il ferait).
- **Seule règle** : ne jamais mettre le `+966 59 610 1097` lui-même — la garde
  131021 sauterait les fiches (Meta interdit à un numéro de s'écrire à lui-même).

### b. Numéro de la boutique (l'émetteur public `+966…`)
- Il est lié à la configuration WhatsApp Business (phone_id).
- La **bascule prod** change le phone_id des 4 nœuds d'envoi (test → prod) :
  `node scripts/switch-wa-prod.mjs` (dry-run) puis `--apply --advisor=<numéro conseiller>`.
- Après la bascule, **tout** part du `+966 59 610 1097`, et les vrais clients
  reçoivent les réponses de l'IA.

---

## 5. Aide-mémoire — décisions validées (12/12/2026)

| Décision | Valeur |
|---|---|
| Autonomie de l'IA | **L2 direct** — routine auto dès la prod, optimisation continue (matrice intention → action réglable) |
| Mode de fiche | **`escalade`** — commandes confirmées/payées + exceptions seulement |
| Canal de la fiche | **Console + push** — pas de fenêtre 24 h, pas de ping quotidien |
| Relais commande | **Le conseiller** : vérification paiement, préparation, expédition, livraison |
| Auth console | **2 PINs** + anti-brute force ; liaison numéro WhatsApp possible plus tard |
| Prix | Uniquement `docs/liste-prix-officielle.md` — jamais inventés |
| Relances | 1re et 2e en texte libre dans la fenêtre 24 h, puis `perdu` |

### Reste à faire
1. Déployer sur Vercel (console en ligne + variables).
2. Basculer l'ingest n8n sur `https://ennakhlaelmubaraka.com/api/wa/ingest`.
3. Vérifier le numéro `+966…` dans le Gestionnaire WhatsApp, puis bascule prod.
4. Qualité de traduction : passer la traduction finale à Gemini
   (« sukkari » → « sucre en rouleaux » chez Google Translate).

---

*Source : `docs/console-conseiller.md` (spécification complète) · `docs/JOURNAL-OPERATIONS.md` (historique) ·
référentiel prix : `docs/liste-prix-officielle.md`.*
