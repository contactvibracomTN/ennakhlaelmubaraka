# Console conseiller — rôles, schéma et maquette

**Version :** 1.1 — décisions validées
**Date :** 12 décembre 2026
**Statut :** configuraton retenue : **L2 direct** (routine auto) + `fiche_mode=escalade` +
`fiche_canal=console` + conseiller en charge des commandes confirmées/payées.
Aucun code n8n ni Next.js modifié. Maquette : `docs/maquette-conseiller.html`.

---

## 1. Le problème à résoudre

Aujourd'hui, le workflow entrant envoie la fiche AR au numéro configuré dans
`Config conseiller (test)` (`+216 25 924 530`). En production, ce numéro était
confondu avec le numéro expéditeur `+966 59 610 1097` : Meta refuse alors
l'envoi avec l'erreur **131021** (*sender and recipient phone number is the
same*).

La cible rétablit deux rôles distincts, **un seul numéro public** :

- le **commercial de la boutique** détient le `+966 59 610 1097` (le numéro que
  voient les clients) ;
- le **conseiller** utilise **son propre numéro** (différent de `+966…`), jamais
  publié, uniquement pour recevoir les fiches et répondre.

Le numéro du conseiller n'est pas une nouvelle ressource : c'est son téléphone.
Aucun second conseiller, aucun second numéro de boutique.

---

## 2. Rôles

| Rôle | Numéro | Surface de travail | Ce qu'il fait | Ce qu'il ne fait pas |
|---|---|---|---|---|
| **Client** | le sien | WhatsApp | écrit au `+966 59 610 1097`, reçoit dans sa langue | ne voit jamais la fiche, la traduction AR, ni l'état interne |
| **Commercial** | `+966 59 610 1097` (public) | **console web** (PWA sur téléphone/tablette) | supervise, prend la main, gère les exceptions, garde la relation client | ne modifie pas les prix hors liste, ne tranche pas une négociation |
| **Conseiller** | **son numéro** (≠ `+966…`) | **WhatsApp** (fiches) + console (historique) | **traite les commandes confirmées/payées** (vérification paiement, préparation, expédition, livraison, suivi) + négociation, réclamation, cas sensible | ne retape pas le routine : l'IA l'a déjà traité |
| **IA (Gemini)** | — | n8n | **répond seule au routine** (infos, prix officiels, disponibilité, commande, adresse, paiement, relances), traduit, extrait l'état, escalade le reste | n'invente jamais un prix, ne négocie pas, ne gère pas une réclamation |
| **n8n** | — | local + ngrok | route, applique les règles, envoie depuis le `+966…`, journalise | — |

> **Point dur :** le `+966 59 610 1097` est sur Cloud API. Il ne peut donc pas
> être utilisé dans l'app WhatsApp au même moment (sauf coexistence, écartée :
> partenaire obligatoire, fonctions API en moins, et la traduction resterait à
> faire ailleurs). Le commercial travaille donc dans la console, qui **est** son
> WhatsApp côté boutique.
>
> **Fiche WhatsApp :** elle n'est gratuite que si la fenêtre 24 h du conseiller
> est ouverte (il doit avoir écrit au numéro boutique dans les 24 h). Sinon
> 131047. Voir §4.1 : la console + push est la seule voie 100 % gratuite et
> fiable ; la fiche WhatsApp exige un ping quotidien.

---

## 3. Schéma des flux

```
CLIENT (sa langue)
   │ écrit à +966 59 610 1097
   ▼
META CLOUD API — WABA prod
   ▼
n8n ENTRANT
   langue + traduction AR + état P1 + décision Gemini
   │
   ├─ reply ──────────────► n8n SORTANT ──────────────► CLIENT
   │  (routine)              AR → langue                 (sa langue)
   │
   ├─ validate ───────────► CONSOLE + push ───────────► commercial
   │  (sensible)               │ réponse AR              (1 clic)
   │                           ▼
   │                        n8n SORTANT ──────────────► CLIENT
   │
   └─ order / handoff ────► CONSEILLER (son numéro)
      (commande /            │ réponse AR
       exception)            ▼
                          n8n SORTANT ──────────────► CLIENT
```

Le client ne voit qu'une chose : une réponse dans sa langue, depuis le numéro
de la boutique — qu'elle vienne de l'IA ou d'un humain. La fiche, la traduction
AR et l'état restent internes. La console voit **tout**, y compris les réponses
auto, pour superviser.

---

## 4. Routage : l'IA répond d'abord, l'humain prend le relais

Le routage ne se fait plus « fiche ou pas fiche » : chaque message reçoit une
**décision** (`action`) produite par Gemini, et n8n l'applique.

| `action` | Comportement | Qui répond | Coût |
|---|---|---|---|
| `reply` | l'IA envoie **seule** la réponse au client, immédiatement | IA | 0 clic, message de service |
| `validate` | l'IA prépare la réponse, le commercial/conseiller valide ou corrige dans la console | humain | 1 clic |
| `order` | **relais normal** : commande confirmée et/ou payée → fiche « commande à traiter » au conseiller (paiement, préparation, livraison, suivi) | conseiller | 1 prise en charge |
| `handoff` | **exception** : alerte immédiate (console + push, fiche WhatsApp si fenêtre ouverte) | conseiller | 1 prise en main |

`fiche_mode` ne pilote plus que les cas `validate`/`handoff` :

| Mode | Comportement | Usage |
|---|---|---|
| `escalade` (**retenu**) | `reply` automatique sur le routine ; fiche uniquement si `order` (commande confirmée/payée), `needs_human`, `action=handoff`, confiance basse ou demande explicite | **production — L2 direct** |
| `validation` | **chaque** message passe en `validate` : l'IA propose, l'humain clique | roue de secours si un reply auto tourne mal |
| `tout_auto` | `reply` partout sauf `handoff` explicite | non recommandé (négociation, réclamation) |

**Différence `validation` / `escalade` :**

- En `validation`, la fiche est le **chemin par défaut** : *tout* message client
  produit une fiche avec le brouillon IA ; l'IA ne parle jamais seule. L'humain
  lit, corrige, clique. 100 % des messages passent par un humain → aucune
  automatisation. Sert uniquement à mesurer la qualité de l'IA sans risque.
- En `escalade`, la fiche est le **chemin d'exception** : l'IA envoie elle-même
  le routine ; l'humain n'est notifié que pour une commande à traiter, un cas
  sensible, une exception ou une confiance basse.

Dans les deux modes : le commercial voit tout dans la console (supervision) et
le relais `order` (commande confirmée/payée) est toujours actif.

Canal de la fiche (`fiche_canal`) :

- `console` (défaut recommandé) : la fiche s'affiche dans la console, notification
  push. Aucune fenêtre, aucun numéro supplémentaire, 0 coût.
- `whatsapp` : la fiche part sur le numéro du conseiller. Exige une fenêtre
  24 h ouverte (§4.1) — donc un ping quotidien ou un template payant.

Règles communes :

- Le commercial **voit tout** dans la console, quel que soit le mode.
- Une conversation a **un propriétaire** : `ia`, `commercial` ou `conseiller`.
  La fiche ne part au conseiller que si le propriétaire n'est pas déjà
  `conseiller` (anti-doublon).
- `needs_human` est posé par Gemini : réclamation, négociation, **problème** de
  paiement, exception livraison, prix hors liste, demande explicite.
- `action=order` n'est **pas** une exception : c'est le passage de relais
  normal dès que la commande est confirmée et/ou payée (§4.3).
- **Garde 131021** : avant l'envoi de la fiche, si
  `conseiller_number == business_number`, l'envoi est sauté et journalisé. Le
  flux client continue, rien n'échoue.
- Le conseiller peut rendre la main (`handoff → commercial`) ; la fiche suivante
  ne lui est plus envoyée.

### 4.1 Contrainte de la fenêtre 24 h sur la fiche WhatsApp

La fiche est un message **libre** envoyé par la boutique au conseiller. Meta
n'autorise ce message que si le conseiller a écrit au numéro boutique dans les
**24 dernières heures** ; sinon l'envoi échoue avec **131047**. Trois solutions :

| Solution | Coût | Fiabilité | Remarque |
|---|---|---|---|
| **Console + notification push** (recommandé) | 0 | totale | aucune fenêtre, aucun numéro supplémentaire |
| **Ping quotidien** : le conseiller envoie « 1 » au numéro boutique chaque matin | 0 | dépend de l'humain | le ping ouvre 24 h ; chaque réponse du conseiller relance la fenêtre |
| **Template utility** pour la fiche | payant | totale | contraire à la règle « tout gratuit » |

Si le mode `whatsapp` est choisi, le workflow doit : détecter le 131047 sur la
fiche, **ne pas** envoyer le template de repli « commande prête » au conseiller
(il est réservé au client), et basculer la fiche vers la console + push.

### 4.2 Autonomie de l'IA — qui répond à quoi

Le conseiller ne doit **pas** traiter chaque message. La cible est **L2** :

| Niveau | Comportement | Statut |
|---|---|---|
| **L0** | traduction seule, l'humain écrit tout | rejeté : pas d'automatisation |
| **L1** | l'IA propose, l'humain valide chaque message | rodage 1–2 semaines |
| **L2** | l'IA répond seule au routine ; l'humain traite les commandes confirmées et les exceptions | **cible** |
| **L3** | tout auto, même la négociation | non recommandé |

#### Matrice d'intentions

| Intention | Exemple client | Décision | Qui |
|---|---|---|---|
| Salutation, présentation | « Bonjour, quelles variétés ? » | `reply` | IA |
| Prix officiel | « Combien le Sukkari 3 kg ? » | `reply` | IA |
| Disponibilité | « Avez-vous du Ajwa ? » | `reply` | IA |
| Calcul quantité / grille 3-7-20 kg | « 7 kg, ça fait combien ? » | `reply` | IA |
| Commande + adresse | « Je veux 3 kg, livraison à Riyad » | `reply` (capture) | IA |
| Paiement (instructions officielles) | « Comment payer ? » | `reply` | IA |
| **Commande confirmée** (adresse + prix acceptés) | « D'accord, j'ai confirmé » | **`order`** | **conseiller** |
| **Paiement reçu / preuve envoyée** | « J'ai payé, voici le reçu » | **`order`** | **conseiller** (vérification + suite) |
| Suivi de commande | « Où est ma commande ? » | `reply` si l'état est à jour, sinon `handoff` | IA / conseiller |
| Relance 1 et 2 | — | `reply` (texte libre, 24 h) | IA |
| Langue, reformulation | — | `reply` | IA |
| Remise / négociation | « Tu peux faire 40 SAR ? » | `validate` | commercial |
| Réclamation / avis négatif | « Les dattes sont abîmées » | `handoff` | conseiller |
| Problème de paiement | « J'ai payé mais rien reçu » | `handoff` | conseiller |
| Exception livraison | « Livrer demain avant 8 h » | `validate` | commercial |
| Prix hors liste / gros volume | « 500 kg, prix ? » | `validate` | conseiller |
| Demande explicite d'humain | « Je veux parler à quelqu'un » | `handoff` | conseiller |
| Colère, juridique, remboursement | — | `handoff` | conseiller |
| Confiance IA basse / malentendu répété | — | `handoff` | conseiller |

#### Garde-fous (non négociables)

- **Prix** : uniquement `docs/liste-prix-officielle.md`. Prix introuvable →
  `handoff`, jamais d'invention.
- **Frais de livraison** : uniquement ceux de la politique écrite ; sinon
  `validate`.
- **Aucune remise** hors grille, aucune promesse de délai non vérifiée, aucune
  allégation santé.
- **Opt-out** : « stop » / « لا ترسل » → arrêt immédiat, statut `optout`.
- **Relances** : 1re et 2e seulement, puis `perdu` et clôture (spec existante).
- **Prise de main** : dès que l'humain intervient, l'IA se tait sur cette
  conversation (`owner=humain`). Le commercial peut reprendre la main à tout
  moment depuis la console.
- **Journalisation** : chaque message (IA ou humain) est enregistré avec
  `author`, `action`, `confidence`, `intent`.

#### Bascule et optimisation continue (L2 direct, retenu)

1. **L2 direct** : `fiche_mode=escalade` dès le départ. `reply` actif sur les
   intentions sûres (salutation, prix, disponibilité, commande, adresse,
   paiement, relance) ; `order`, `validate`, `handoff` partent à l'humain.
2. **Optimisation à l'usage** : la matrice `intent → action` et le seuil de
   confiance vivent dans une table `Config IA` (n8n). On élargit ou on resserre
   intention par intention, sans réécriture. Retour arrière immédiat : un champ
   (`fiche_mode=validation`) remet l'humain sur chaque message.
3. Chaque réponse IA est journalisée (`intent`, `confidence`, `action`) : les
   corrections faites par l'humain sur les cas `validate`/`handoff` servent à
   affiner le prompt et la matrice.

#### Ce que voit le conseiller

La console reste la **supervision** : toutes les conversations, y compris les
réponses auto, avec badge `IA`, confiance, intention et bouton **Prendre la
main**. Elle a **deux files** distinctes :

1. **Commandes à traiter** (`action=order`) : le relais normal après
   confirmation/paiement.
2. **Exceptions** (`action=handoff` / `validate`) : négociation, réclamation,
   problème de paiement, demande d'humain.

Les notifications ne partent que pour ces deux files — pas pour chaque message
routine. Le conseiller ne retape donc pas les réponses : il traite les
commandes et arbitre les cas sensibles.

### 4.3 Après la commande — le relais normal vers le conseiller

Dès que la commande est **confirmée** (prix accepté + adresse) ou que le client
annonce un **paiement**, Gemini pose `action=order` : ce n'est pas une
exception, c'est la suite normale du parcours.

| Étape | Qui | Ce qui se passe |
|---|---|---|
| Devis, variété, quantité, adresse | IA | réponse auto, état P1 mis à jour |
| Confirmation client | IA | message de confirmation + instructions de paiement officielles |
| Vérification du paiement | **conseiller** | l'IA ne confirme **jamais** un paiement ; elle passe la main |
| Préparation, expédition, livraison | **conseiller** | met à jour l'état, répond au client si besoin |
| Suivi routine | IA | seulement si l'état est à jour ; sinon `handoff` |
| Clôture | **conseiller** | `livre` / `cloture` / `perdu` |

La fiche « commande à traiter » contient : nom, numéro, adresse, variété,
quantité, prix, statut de paiement, horodatages et lien console. Le conseiller
y fait : **Paiement reçu**, **Préparé**, **Expédié**, **Livré**, **Clôturé**.

Tant que le propriétaire est `conseiller`, l'IA **se tait** sur ce fil : elle ne
double pas l'humain. Le commercial peut reprendre la main ou rendre la
conversation à l'IA depuis la console.

---

## 5. Pourquoi la fiche ne peut pas arriver « dans le fil du client »

Trois verrous, indépendants du rôle de Gemini :

1. **131021** : un numéro Cloud API ne peut pas s'écrire à lui-même.
2. **Pas de note privée** dans une conversation WhatsApp 1:1 : tout message
   envoyé dans le fil est lu par le client.
3. **Pas de traduction après envoi** : si le conseiller répond depuis l'app,
   le client reçoit l'arabe immédiatement ; n8n ne peut plus traduire.

La fiche doit donc passer par un canal **privé** : le WhatsApp du conseiller
(numéro différent) ou la console. C'est exactement ce que fait le schéma.

---

## 6. Maquette

Fichier : `docs/maquette-conseiller.html` (à ouvrir dans le navigateur).

### Écran A — Console commercial, boîte de réception

- En-tête « Nakhla · Commercial », statut en ligne, mention **routine auto**.
- Filtres : **À traiter** (commandes + exceptions), Tous, IA auto, Conseiller.
- Chaque ligne : nom, drapeau de langue, aperçu du dernier message, badge
  d'état (`Prix envoyé`, `Commande confirmée`, `Adresse`, `Négociation`), badge
  **IA auto** quand la réponse est partie seule, propriétaire, heure, non-lu.
- Barre basse : Boîte, Clients, Relances, Prix, Réglages.

### Écran B — Console commercial, conversation

- En-tête : nom, numéro, langue, état, propriétaire.
- Bandeau vert **« Réponse IA envoyée à 10:02 »** + bouton **Prendre la main**.
- Bandeau **fenêtre 24 h** : « reste 21 h 38 » (texte libre gratuit).
- Message client **dans sa langue** + bloc « Traduction AR ».
- Carte **Réponse IA** : texte AR, prix officiel cité (`50 SAR · 3 kg`, R19),
  boutons *Corriger* / *Prendre la main* (en L2 elle est déjà partie ; en L1 le
  bouton devient *Utiliser*).
- Composeur en arabe (RTL) + envoyer.
- Actions : **Devis**, **Passer au conseiller**, **Clôturer**.

### Écran C — WhatsApp du conseiller, commande à traiter

- Fil « Nakhla — Fiche » (le numéro de la boutique).
- Fiche entrante **commande confirmée** (le relais normal) :
  - `🧾 COMMANDE #1042 · Chen Wei (zh)`
  - état `commande confirmée` + variété + quantité + prix
  - statut paiement (`à vérifier`)
  - adresse + téléphone
  - lien « Ouvrir dans la console »
- Réponse du conseiller en arabe (accusé + prochaine étape).
- Légende : « Part traduite en chinois, depuis +966 59 610 1097 ».
- Les **exceptions** (négociation, réclamation) arrivent dans le même fil,
  avec le badge `EXCEPTION` et un motif.

### Écran D (optionnel) — File de validation conseiller

Cartes `needs_human` triées par ancienneté, avec SLA, bouton *Prendre*,
*Répondre*, *Rendre au commercial*. Utile seulement en mode `escalade`.

---

## 7. Données

### 7.1 `wa_messages` (Neon — lecture console)

| Colonne | Type | Note |
|---|---|---|
| `id` | bigserial | PK |
| `wa_id` | text | numéro client, chiffres seuls |
| `direction` | text | `in` / `out` |
| `author` | text | `client`, `commercial`, `conseiller`, `ia` |
| `text_original` | text | texte reçu ou envoyé |
| `text_ar` | text | traduction AR (entrant) ou source AR (sortant) |
| `lang` | text | `ar`, `fr`, `en`, `zh-CN`, … |
| `wamid` | text | id Meta (déduplication) |
| `action` | text | `reply`, `validate`, `order`, `handoff` (messages IA) |
| `intent` | text | intention détectée (`prix`, `commande`, `negociation`, …) |
| `confidence` | numeric | confiance Gemini (messages IA) |
| `status` | text | `sent`, `delivered`, `read`, `failed` |
| `created_at` | timestamptz | défaut `now()` |

Index : `(wa_id, created_at desc)`, `(wamid)` unique.

### 7.2 `wa_conversations` (miroir de `etat_client`)

`wa_id`, `profile_name`, `langue`, `etape`, `variete`, `quantite`, `adresse`,
`owner`, `needs_human`, `order_ref`, `payment_status`, `order_status`,
`dernier_msg_client_at`, `dernier_msg_magasin_at`, `relance_count`,
`statut_relance`, `unread`.

`order_status` : `confirmee`, `paiement_recu`, `prepare`, `expedie`, `livre`.
`payment_status` : `a_verifier`, `recu`, `refuse`.

`etat_client` reste la source pour l'automatisation n8n (P1). Le miroir est
mis à jour par `Enregistrer état client (P1)` (un POST de plus, non bloquant).

### 7.3 Rétention

Messages : 90 jours en base, puis archive JSON dans le Drive (gratuit). Aucun
message client n'est exposé au public.

---

## 8. Modifications n8n (noms exacts)

### Workflow entrant `GDOiIq4ME3ehGXrW`

| Nœud | Action |
|---|---|
| `Config conseiller (test)` | renommer **`Config rôles`** ; `commercial_number=966596101097`, `conseiller_numbers=<num>`, `fiche_mode=escalade` (retenu), `fiche_canal=console`, `business_number=966596101097` |
| `Est-ce le conseiller ?` | tester **uniquement** `conseiller_numbers` (jamais le commercial) |
| `Gemini — suggestion IA` | prompt enrichi : sortir un JSON `{intent, action: reply\|validate\|order\|handoff, confidence, needs_human, text_ar, motif}` + matrice d'intentions + garde-fous §4.2 |
| **`Router action` (nouveau, Switch)** | `reply` → envoi auto ; `validate` → console/fiche ; `order` → fiche commande au conseiller ; `handoff` → console + alerte conseiller |
| **`Envoyer réponse IA` (nouveau)** | appelle le workflow sortant avec `author=ia`, garde 131021, `onError=continue` ; en cas d'échec → bascule `validate` |
| `Préparer fiche conseiller (AR)` | ajouter `fiche_id`, `owner`, `console_url`, `business_number`, `motif`, `confidence` |
| `Fiche + suggestion IA` | ajouter `needs_human`, `motif`, `owner`, `console_url` au JSON de sortie |
| **`Router fiche` (nouveau, IF)** | `fiche_mode=validation` **ou** `needs_human` **ou** `handoff` → envoi ; sinon stop |
| `Envoyer fiche AR au conseiller (WhatsApp)` | cible `conseiller_numbers[0]` ; **garde 131021** si égal à `business_number` ; `onError=continue` |
| **`Enregistrer fiche (console)` (nouveau, HTTP)** | POST `wa_messages` (direction `in`, author `client`) + `wa_conversations` (owner, needs_human) |
| **`Journaliser fiche` (nouveau, Code)** | trace `fiche_id`, destinataire, statut, `action`, `intent`, `confidence` |
| `Préparer réponse conseiller` | ajouter `author=conseiller`, `owner=conseiller` ; mapper `last_client` par conseiller si plusieurs |
| `Horodater réponse magasin (P1)` | ajouter `owner=conseiller` |
| **`Enregistrer message client` (nouveau, HTTP)** | après traduction : message entrant complet |
| **`Enregistrer message sortant` (nouveau, HTTP)** | après envoi réel : texte final + langue cible + `author` (`ia` ou humain) |

### Workflow sortant `8u1dTSGlNJ8VKhYy`

| Nœud | Action |
|---|---|
| `Valider payload entrant` | accepter `author` (`commercial` / `conseiller`) et `source` (`console` / `whatsapp`) |
| **`Enregistrer message sortant` (nouveau, HTTP)** | après `Répondre 200` : journaliser le texte final |
| `WhatsApp Cloud API — envoyer message` | passer au `phone_id` prod lors de la bascule |

### Workflow relance

| Nœud | Action |
|---|---|
| envoi | passer au `phone_id` prod |
| après envoi | `Enregistrer message sortant` (author `ia`) |

Aucune modification de la logique P1, des états, des règles de relance ni des
templates.

---

## 9. Console Next.js

### Pages

- `/admin/conseiller` — boîte de réception (écran A), onglets **Commandes** et **Exceptions**.
- `/admin/conseiller/[waId]` — conversation (écran B).
- `/admin/conseiller/commandes` — file des commandes confirmées/payées à traiter (`order_status`).
- `/admin/conseiller/validation` — file `needs_human` (écran D, optionnel).

### API (server-side uniquement)

| Route | Rôle | Effet |
|---|---|---|
| `GET /api/wa/conversations` | commercial, conseiller | liste + compteurs |
| `GET /api/wa/messages?wa_id=` | commercial, conseiller | 50 derniers messages |
| `POST /api/wa/reply` | commercial, conseiller | `{wa_id, text_ar, author}` → webhook n8n `whatsapp-reply-ar` |
| `POST /api/wa/takeover` | commercial, conseiller | `{wa_id}` → `owner=humain`, l'IA se tait sur cette conversation |
| `POST /api/wa/order-status` | conseiller | `{wa_id, statut}` : `paiement_recu`, `prepare`, `expedie`, `livre` |
| `POST /api/wa/handoff` | commercial, conseiller | `{wa_id, to}` |
| `POST /api/wa/close` | conseiller | `{wa_id, statut}` (`cloture`, `perdu`, `optout`) |
| `POST /api/wa/relance` | conseiller | relance manuelle dans la fenêtre 24 h |

Le navigateur ne touche jamais la clé n8n : la route Next.js appelle ngrok avec
le header secret. Auth (**validé le 12/12**) : **2 PINs distincts** (`commercial`,
`conseiller`) → cookie HMAC httpOnly avec claim `role`, limite de tentatives
(anti-brute force) et journal d'audit par rôle. L'accès n'est **pas** lié au
numéro WhatsApp : c'est un choix assumé — révocation = changer le PIN. La
liaison à un numéro WA (code reçu sur WhatsApp au premier login/appareil)
reste possible en renfort sans refonte.

### Hébergement

- Next.js sur Vercel (déjà en place), Neon pour `wa_messages` (gratuit).
- n8n local + ngrok (déjà en place), joignable par la route serveur.
- PWA : manifest + service worker, icône sur l'écran d'accueil, notifications
  push pour le commercial ; WhatsApp pour le conseiller.

### 9.1 Implémentation (12/12) — état réel

Livré et testé (voir journal §8) : auth **2 PINs** + anti-brute force,
pages boîte + conversation (files À traiter / Commandes / Exceptions / IA,
badges `IA auto`, fenêtre 24 h, composeur RTL, **Prendre la main / Rendre à
l'IA**, suivi de commande), API complète, store Neon (`wa_messages`,
`wa_conversations`), alimentation n8n → `/api/wa/ingest` (entrant, sortant,
échec d'envoi → fiche humain) et sync de la prise de main n8n ⇄ console
(webhook `console-owner` : l'IA se tait sur les fils tenus par un humain).

Variables d'environnement requises (local `.env.local` + **Vercel**) :
`CONSOLE_PIN_COMMERCIAL`, `CONSOLE_PIN_CONSEILLER`, `NAKHLA_WEBHOOK_URL`,
`NAKHLA_WEBHOOK_SECRET`, `WA_N8N_OWNER_URL`, `DATABASE_URL`.

Au déploiement : baser l'ingest n8n sur
`https://ennakhlaelmubaraka.com/api/wa/ingest` (aujourd'hui
`http://localhost:3100/api/wa/ingest` en dev).

---

## 10. Coût et limites

| Poste | Coût |
|---|---|
| n8n local + Data Tables | 0 |
| Gemini (clé gratuite) | 0 |
| Vercel + Neon free tier | 0 |
| Messages de service | 1 000/mois/numéro gratuits (depuis le 1/10/2026), puis tarif pays |
| Templates hors fenêtre 24 h | payants → **on ne les utilise pas** pour les relances |

La fiche au conseiller est un message de service (numéro différent) : elle
compte dans le quota, volume très faible. **En L2, les réponses auto comptent
aussi** : 1 000 messages/mois ≈ 33/jour. Au-delà, Meta facture quelques
millièmes de dollar ; sans moyen de paiement, Meta ne livre pas au-delà du
quota (à surveiller si le volume explose).

> **À vérifier selon le type de campagne :** les conversations ouvertes depuis
> une pub **Click-to-WhatsApp** peuvent bénéficier d'une fenêtre d'entrée
> gratuite plus longue que 24 h (jusqu'à 7 jours selon Meta). Si les campagnes
> Ads sont en Click-to-WhatsApp, une partie des réponses auto peut donc être
> gratuite au-delà des 1 000/mois. À confirmer dans WhatsApp Manager avant de
> s'appuyer dessus.

**Attention :** la fiche WhatsApp gratuite exige une fenêtre 24 h ouverte côté
conseiller (§4.1). Sans ping quotidien, elle échoue en 131047 — et le template
de repli « commande prête » ne doit jamais partir au conseiller. La console +
push reste la seule solution gratuite sans contrainte.

---

## 11. Décisions — validées le 12/12/2026

1. **Le `+966 59 610 1097` est bien le numéro du commercial**, et il reste sur
   Cloud API (donc pas d'app WhatsApp dessus) : le commercial travaille dans la
   console. **Validé.**
2. **Niveau d'autonomie** : **L2 direct** — l'IA répond seule au routine dès la
   mise en production, optimisation continue de la matrice et du seuil à
   l'usage. **Validé.** Le mode `validation` reste la roue de secours (un champ).
3. **Mode de fiche** : `escalade` — fiche seulement pour les commandes à
   traiter et les exceptions. **Validé.**
4. **Canal de la fiche** : **console + push** (0 contrainte, pas de fenêtre
   24 h, pas de ping quotidien). **Validé.**
5. **Traitement des commandes** : le **conseiller** vérifie le paiement et gère
   la suite (préparation, expédition, livraison) ; la commande part au
   conseiller dès `commande_confirmee` ou l'annonce du paiement. **Validé.**

### Décisions restantes (non bloquantes pour le démarrage)

6. **Langue de l'interface** : FR pour le commercial + contenu AR, ou interface
   AR-first ?
7. **Stockage console** : miroir Neon (recommandé) ou webhooks n8n uniquement ?
8. **Prix hors liste** : interdit à l'IA, `validate`/`handoff` vers le conseiller ? (défaut recommandé : oui)
9. **Relances** : automatiques en texte libre dans la fenêtre 24 h, validation
   conseiller pour la 2e ? (la spec actuelle reste valable)

---

## 12. Ce qui ne change pas

- Un seul numéro public : `+966 59 610 1097`.
- Le client écrit et reçoit toujours au même numéro, dans sa langue.
- L'extraction d'état P1, les 9 états, les règles de relance, les templates.
- **L'IA est la première répondante** : auto sur le routine (L2), validation et
  handoff sur le sensible ; l'humain peut toujours prendre la main.
- **Le relais commande est humain** : dès que la commande est confirmée/payée,
  elle part au conseiller pour la suite (paiement, préparation, livraison). Ce
  n'est pas une exception, c'est le cœur du travail du conseiller.
- Les prix : uniquement `docs/liste-prix-officielle.md`.
