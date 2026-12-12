# Architecture WhatsApp — Nakhla

Deux workflows n8n, deux sens de circulation, un point de passage unique : Meta
Cloud API. Ce document décrit le trajet réel (vérifié dans l'instance, pas dans
le fichier du dépôt) et les risques à chaque étape.

---

## 1. Identités

| | Test (actif) | Production (inutilisée) |
|---|---|---|
| App Meta | `NakhlaWAmngt` = `1195663766127310` | app `1143680903703001` (inaccessible) |
| WABA | `2088451348470262` | `667256762891677` |
| `phone_number_id` | `1566609479858411` | `711380935382733` |
| Numéro | `+1 555-194-5383` (Test Number) | `+966 59 610 1097` |
| Vérification | `VERIFIED`, qualité `GREEN` | `NOT_VERIFIED`, 0 template |
| Templates | 0 (à créer) | 0 |

Les deux workflows pointent aujourd'hui sur **le numéro de test**.

---

## 2. Sens entrant — client → conseiller

```
 CLIENT WHATSAPP
      │  texte / bouton / média
      ▼
┌─────────────────────────────────────────────────────────┐
│ META CLOUD API — WABA 2088451348470262                  │
│ POST JSON signé (X-Hub-Signature-256)                   │
└────────────────────────┬────────────────────────────────┘
                         │  callback enregistré le 11/12
                         ▼
┌─────────────────────────────────────────────────────────┐
│ CLOUDFLARE WORKER — nakhla-relay (24/7)                 │
│  GET  /webhook/whatsapp-nakhla → hub.challenge          │
│  POST /webhook/whatsapp-nakhla                          │
│    ├─ vérifie X-Hub-Signature-256 si APP_SECRET posé    │
│    ├─ n8n 2xx  → {"status":"forwarded"}                 │
│    └─ n8n KO   → file KV NAKHLA_QUEUE (TTL 7 j)          │
│         ▲ cron * * * * * rejoue tant que n8n est KO     │
└────────────────────────┬────────────────────────────────┘
                         │  ngrok (policy X-Nakhla-Secret)
                         ▼
┌─────────────────────────────────────────────────────────┐
│ n8n — Nakhla WA Entrant (GDOiIq4ME3ehGXrW)              │
│                                                         │
│ ① Webhook Meta (message entrant)                        │
│ ② Parse & filtrer (ignorer statuts)                     │
│     └── statuts ──► Analyser échec 131047 ? ──► repli    │
│         (failed/131047 → template, anti-doublon wamid)  │
│ ③ Si skip=true → ignorer ──── skip ──► STOP             │
│ ④ Langue mémorisée (Data table nakhla_langues)           │
│ ⑤ Langue client (mémoire + détection)                   │
│ ⑥ Mémoriser langue (Data table)                         │
│ ⑦ Langue ≠ ar ?                                         │
│      ├── non ──────────────────────┐                    │
│      └── oui ─► Google Translate → AR ─┐                │
│                                        ▼                │
│ ⑧ Préparer fiche conseiller (AR)                        │
│ ⑨ Envoyer fiche AR au conseiller (WhatsApp)             │
└────────────────────────┬────────────────────────────────┘
                         │ POST graph.facebook.com/v25.0/<phone_id>/messages
                         ▼
                    CONSEILLER
```

**Branche P1 — extraction d'état (relance contextuelle, depuis le 12/12)**

En parallèle de `Construire contexte IA`, la sortie de `Préparer fiche
conseiller (AR)` alimente la chaîne suivante (aucun message client) :

```
⑧b Lire état client (P1)          Data Table etat_client (get, alwaysOutputData)
    → Préparer extraction état (P1)  contexte : dernier message + AR + historique 8
    → Gemini — extraire état (P1)    JSON strict, retry ×3, onError continue
    → Normaliser état (P1)           validation des états + repli sur l'état précédent
    → Enregistrer état client (P1)   upsert sur wa_id
```

La branche conseiller ajoute `Horodater réponse magasin (P1)` (upsert de
`dernier_msg_magasin_at`) sur la sortie de `Préparer réponse conseiller`.
Table `etat_client` : `etape` ∈ {nouveau, prix_demande, prix_envoye,
commande_formulee, commande_confirmee_attente_adresse, commande_confirmee,
cloture, perdu, optout} + variété/quantité/adresse/confiance + compteurs de
relance. Spécification complète : `docs/relance-contextuelle.md`.

---

## 3. Sens sortant — conseiller → client

```
 CONSEILLER (ou Make)
      │  POST { wa_number, advisor_text_ar }
      ▼
┌─────────────────────────────────────────────────────────┐
│ n8n — Nakhla WA Sortant (8u1dTSGlNJ8VKhYy)              │
│                                                         │
│ ① Webhook réponse conseiller (AR)  [Header Auth]        │
│ ② Valider payload entrant                               │
│ ③ Récupérer langue client (Data table nakhla_langues)   │
│ ④ Déterminer langue cible                               │
│ ⑤ Langue ≠ ar ?                                         │
│      ├── non ─► Garder texte AR ─────────┐              │
│      └── oui ─► Construire prompt        │              │
│                 └► Google Translate ─────┤              │
│                    └► Normaliser ────────┤              │
│                         └─ échec ► 502   │              │
│                                          ▼              │
│ ⑥ WhatsApp Cloud API — envoyer message  [Header Auth]   │
│      ├── 200 ─► Répondre 200 (envoyé)                   │
│      └── 4xx ─► Analyser échec (fenêtre 24 h ?)         │
│             ├─ autre erreur ───────► Répondre 502       │
│             └─ 131047 / re-engagement ─►                │
│                WhatsApp Cloud API — template repli      │
│                  ├── 200 ─► Répondre 200 (template)     │
│                  └── 4xx ─► Répondre 502                │
└────────────────────────┬────────────────────────────────┘
                         │ POST graph.facebook.com/v21.0/1566609479858411/messages
                         ▼
┌─────────────────────────────────────────────────────────┐
│ META CLOUD API                                          │
│   fenêtre 24 h ouverte  → texte livré                   │
│   fenêtre fermée        → erreur 131047 → repli         │
│   template              → livré même hors fenêtre       │
└────────────────────────┬────────────────────────────────┘
                         ▼
                   CLIENT WHATSAPP
```

---

## 4. Risques par étape

### Sens entrant

| # | Étape | Risque | Sévérité | Correctif |
|---|---|---|---|---|
| E1 | Meta → webhook | App **non souscrite** : aucun message n'arrive (vérifié : 0 exécution le 10/12) | Bloquant | ✅ **résolu le 10/12** : callback enregistré (`?secret=`), champ `messages` souscrit, preuve exécution #75 (challenge GET) puis #85 (message réel) |
| E2 | Webhook | **Aucune vérification de signature** : URL = injection possible | Critique | ✅ **résolu le 11/12** : `APP_SECRET` posé sur le Worker (`wrangler secret put`), preuves 401 sans signature / 200 avec signature / message Meta réel accepté |
| E3 | Webhook | **Deux endpoints** (`message entrant` + `vérification`) alors que Meta n'en accepte qu'un | Bloquant | ✅ **résolu le 10/12** : les deux nœuds partagent le même chemin `whatsapp-nakhla` routés par méthode (GET = vérification, POST = messages) — validé en réel |
| E4 | Parse & filtrer | Types inconnus convertis en `[unsupported type: x]` et envoyés au conseiller | Mineur | Ignorer ou passer le média au conseiller |
| E5 | Parse & filtrer | Statuts `delivered`/`failed` **jetés** : échec d'envoi invisible | Majeur | ✅ **partiellement fermé le 11/12** : les statuts `failed/131047` déclenchent le repli template (anti-doublon par `wamid`) ; les autres statuts restent ignorés — journalisation à prévoir |
| E6 | Data table (lecture) | Panne de la table = exception non gérée, flux stoppé | Majeur | `onError` + fallback langue par défaut |
| E7 | Détection langue | `ur` détecté `ar` ; `ms` et `zh-CN` jamais détectés (retombent en `en`) | Majeur | Détection par API ou choix explicite |
| E8 | Mémoriser langue | Écriture à chaque message, pas d'idempotence | Mineur | `upsert` sur `wa_from` |
| E9 | Google Translate → AR | Clé en clair → **corrigé** (credential `httpQueryAuth`) | — | Fait le 10/12 |
| E10 | Make | Webhook **sans authentification** : URL = injection de fausses fiches | Critique | ✅ **obsolète le 10/12** : le nœud Make a été retiré du workflow entrant (conseiller sur WhatsApp via le WABA) ; le hook Make est inutilisé en attendant le relais de secours |
| E11 | Make | Destination finale non documentée : point unique de perte | Majeur | ✅ **obsolète le 10/12** (même motif) — le relais Make futur remplacera la notification |

### Sens sortant

| # | Étape | Risque | Sévérité | Correctif |
|---|---|---|---|---|
| S1 | Webhook conseiller | Secret `X-Nakhla-Secret` | — | ✅ **résolu le 10/12** : secret rotaté, phase C **5/5** (200 nominal, 401 sans secret, 500 payload incomplet, 200 avec `+`) |
| S2 | Valider payload | `wa_number` réduit aux chiffres, aucune vérification de longueur/format | Mineur | Valider `^[1-9][0-9]{7,14}$` |
| S3 | Data table | Client inconnu → `lang_found = false` non exploité | Bloquant | ✅ **résolu le 11/12** : repli `nakhla_commande_prete` dans la langue mémorisée (défaut `ar`), branché sur l'échec d'envoi |
| S4 | Déterminer langue | Défaut `ar` ici, `en` côté entrant → incohérence | Majeur | Unifier le défaut |
| S5 | Google Translate | Panne → `502` correct, mais **l'arabe n'est jamais envoyé par erreur** | — | Déjà bien géré |
| S6 | Google Translate | Le prompt métier n'est **jamais envoyé** : chiffres/devise non protégés | Majeur | ✅ **niveau 2 fermé le 11/12** : chiffres normalisés vers l'occidental + garde-fou `digits_check` (comparaison source/sortie, alerte sans blocage). Diagnostic : l'altération venait de la **saisie** du conseiller. Niveau 3 (LLM + prompt métier) repoussé |
| S7 | **Envoi WhatsApp** | **Hors fenêtre 24 h** : le texte n'est pas délivré. **Deux modes prouvés en réel** : refus synchrone de l'API, ou `200 + wamid` puis statut `failed/131047` asynchrone (message détruit) | Critique | ✅ **résolu le 11/12** : repli template sur **les deux voies** — (a) dans le workflow sortant à l'erreur d'envoi, (b) dans le workflow entrant au statut `failed/131047` (anti-doublon par `wamid`). Preuves : `ar` + `zh_CN` réels |
| S8 | Envoi WhatsApp | Aucun contrôle de longueur : > 4096 → `400` brut remonté | Mineur | Tronquer ou scinder avant l'appel |
| S9 | Envoi WhatsApp | Token en clair → **corrigé** (credential `httpHeaderAuth`) | — | Fait le 10/12 |
| S10 | Envoi WhatsApp | Aucun `onError`, aucun retry sur erreur réseau | Majeur | ✅ **partiellement fermé le 12/12** : l'agent IA a `retryOnFail` + `onError continueRegularOutput` (la fiche part sans suggestion si l'IA est KO) ; le nœud d'envoi lui-même garde `onError` vers le repli template |
| S11 | Make → n8n | Si Make envoie sans le bon header, `401` silencieux côté Make | Majeur | Vérifier la config Make |

---

## 5. Secrets et credentials

| Secret | Emplacement | État |
|---|---|---|
| Token WhatsApp | credential n8n `Nakhla — WhatsApp Cloud API (numéro de test)` | ✅ migré + **rotation faite le 10/12** (token System User, sans expiration) |
| Clé Google Translate | credential n8n `Nakhla — Google Translate (clé API)` | ✅ migré + **rotation faite le 10/12** |
| `X-Nakhla-Secret` | credential n8n `Nakhla — x-nakhla-make-secret` | ✅ déjà en credential |
| App Secret Meta | nulle part | ❌ à créer pour signer/vérifier les webhooks |

Détail de la rotation Google (10/12) : la clé en service appartenait au projet
**`gestionnaire-avis-gbp`** (et non `translation-machine-511611`, qui n'héberge
aucune clé). Nouvelle clé `Translator machine Nakhla - rotation 2026-12` créée
dans ce projet, restreinte à *Cloud Translation API*, basculée dans le
credential n8n et `.env.local`, vérifiée par 24/24 traductions puis par une
exécution réelle du nœud HTTP ; ancienne clé `Translator machine Nakhla`
supprimée (l'appel de contrôle renvoie `API_KEY_INVALID`).

Détail de la rotation WhatsApp (10/12) :

- l'ancien token **temporaire** (USER, type dev-console, expire ~24 h) est
  introuvable et **non révocable** : il meurt de lui-même à son horizon d'expiration
  (risque résiduel nul passé ce délai) ;
- token **System User** `nakhla-content` créé pour l'app `NakhlaWAmngt`,
  expiration **jamais**, permissions `whatsapp_business_management` +
  `whatsapp_business_messaging`, compte de messagerie de test affecté en
  **Accès total** (vérifié `debug_token` : `type=SYSTEM_USER`, `expires_at=0`) ;
- bascule credential n8n `BFMThmvnazgecpco` + `.env.local` (`WHATSAPP_TOKEN`),
  vérifiée par `GET /me` réel + batterie `env` **4/4** ;
- **fuite corrigée** : le fichier `n8n/Nakhla_WA_Sortant_Traduction_Client.json`
  contenait en clair l'ancien token System User `nakhla-content` de l'app
  `NakhlaMkgApp` (valable jusqu'à début février 2027) — retiré du fichier et
  **révoqué** via Business Manager (tous les tokens de `nakhla-content`). Si un
  scénario Make envoit des messages avec ce token, il doit être re-configuré ;
- template `salam` (ar, corps « السّلام عليكم », catégorie UTILITY) créé à la
  place de `hello_world` pour les envois de test — statut `PENDING` au moment de
  la rotation, batterie déjà basculée dessus (`scripts/wa-test-battery.mjs`).

Les nœuds HTTP référencent désormais les credentials par identifiant ; plus aucun
secret n'est lisible dans le JSON du workflow publié.

---

## 7. Barrière d'ingress — la politique de trafic ngrok

Découverte du 10/12 (elle expliquait des 401 « mystérieux ») : l'agent ngrok ne
forward pas aveuglément vers n8n. Il tourne avec
`--traffic-policy-file C:\Users\BY 4\.n8n\ngrok-policy.yml`, qui **bloque en 401
`{"error":"unauthorized"}` toute requête sur `/webhook*`** — avant même
d'atteindre n8n — sauf si elle porte :

- le header `X-Nakhla-Secret: <secret>`, **ou**
- le query param `?secret=<secret>` (pour Meta, qui ne peut pas envoyer de
  header).

Conséquence : il y a **deux portes** sur un webhook sortant — la politique ngrok,
puis le headerAuth du nœud webhook n8n. Elles sont **unifiées depuis le 10/12**
sur un seul secret et un seul nom de header :

| Emplacement | Valeur |
|---|---|
| `.env.local` (`NAKHLA_WEBHOOK_SECRET`) | secret rotaté (43 car.) |
| credential n8n `Nakhla — x-nakhla-make-secret` | même secret |
| `C:\Users\BY 4\.n8n\ngrok-policy.yml` | même secret (en clair sur disque — acceptable pour un tunnel de dev, à revoir en production) |

Depuis le 11/12, cette barrière ne concerne plus Meta : le callback pointe sur le
Worker Cloudflare, qui ajoute lui-même `X-Nakhla-Secret` en relayant vers n8n.
La policy ngrok protège donc uniquement le tronçon **Worker → n8n**. Tout autre
appelant (test local, outil tiers) doit fournir le même header.

Depuis le 11/12, ngrok et n8n sont lancés par les **tâches planifiées**
`Nakhla-ngrok` et `Nakhla-n8n` (démarrage automatique, redémarrage sur
échec, logs dans `C:\Users\BY 4\.n8n\logs\`). Si une tâche ne tourne pas :
`Planificateur de tâches` → clic droit → `Exécuter`. ⚠️ Le domaine ngrok
gratuit n'accepte qu'un seul tunnel : ne jamais lancer ngrok manuellement
en parallèle de la tâche.

## 8. Le conseiller — décision du 10/12

- Le **conseiller** est le collaborateur de la boutique qui répond aux messages
  WhatsApp et prend les commandes. Il dialogue avec le numéro WABA lui-même ;
  le workflow entrant distingue sa réponse **par son numéro**.
- Numéros :
  - conseiller **test** : `+216 25 924 530` (configuré dans le nœud
    `Config conseiller (test)` du workflow entrant) ;
  - client de test : `+966 58 227 5037` ;
  - **conseiller production : `+966 59 610 1097`** (numéro officiel ; d'autres
    numéros pourront être ajoutés à la liste `advisor_numbers`).
- Routage de la réponse du conseiller : la fiche envoyée au conseiller
  mémorise `staticData.last_client` ; la réponse suivante du conseiller est
  routée vers ce client via le webhook sortant (testé 5/5). Limite connue :
  un seul client « actif » à la fois — à raffiner si le volume augmente.
- Make sort du chemin critique ; il restera un relais de secours (PC éteint).

---

*Journal des opérations : `docs/JOURNAL-OPERATIONS.md`.*

---

## 6. Ce que le schéma rend visible

1. **La chaîne est désormais bidirectionnelle et prouvée en réel** (11/12) :
   `Meta → Worker → n8n entrant → conseiller` a produit 5 exécutions
   `Success` sur un envoi de template, et le sortant répond au client dans sa
   langue.
2. **La fenêtre 24 h n'est plus une impasse** (S7) : un refus Meta
   (`131047`) déclenche le template approuvé, livré même hors fenêtre.
3. **n8n et ngrok sont désormais autonomes** (tâches planifiées, 11/12) :
   redémarrage du PC sans intervention. Le Worker reste toujours actif et
   sa file KV (TTL 7 j) absorbe les coupures.
4. **E2 reste ouvert** tant que `APP_SECRET` n'est pas posé : le Worker sait
   vérifier la signature, il ne le fait pas encore.
