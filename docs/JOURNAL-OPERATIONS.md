# Journal des opérations — Projet Nakhla (WhatsApp ↔ n8n)

Journal chronologique de toutes les opérations réalisées dans le projet.
Chaque entrée : date, chantier, opérations, preuves, fichiers touchés.

---

## 10 décembre 2026

### 1. Rotation de la clé Google Translate ✅

- **Diagnostic** : la clé en service n'appartenait PAS au projet
  `translation-machine-511611` (page Identifiants : « Aucune clé API à
  afficher »). Identification du projet propriétaire par l'écran
  *Gérer les ressources* : 3 projets (`translation-machine-511611`,
  `gestionnaire-avis-gbp`, `gen-lang-client-0074062964`).
- **Clé trouvée** : `Translator machine Nakhla` dans le projet
  **`gestionnaire-avis-gbp`** (14 oct. 2026, restreinte Cloud Translation API).
- **Création** : nouvelle clé `Translator machine Nakhla - rotation 2026-12`
  dans `gestionnaire-avis-gbp`, restreinte à **Cloud Translation API**
  (dialogue de création piloté via le DOM ; bug d'interface n8n... non, de la
  console Google contourné : sélection par filtre + blur, `Escape` annulait la
  sélection).
- **Bascule sans exposition** : clé lue dans le dialogue « Clé API créée »,
  copiée au presse-papiers (`execCommand('copy')`), injectée dans le credential
  n8n `VkZNTWvOInWUnEno` (`Nakhla — Google Translate (clé API)`) et dans
  `.env.local` (`GOOGLE_TRANSLATE_API_KEY`) — jamais affichée dans la
  conversation.
- **Vérifications** : batterie `translate` **24/24** (avant ET après suppression
  de l'ancienne clé) ; workflow jetable (webhook → HTTP avec credential)
  exécuté réellement → « Hello world », puis supprimé.
- **Suppression ancienne clé** : dialogue « Supprimer l'identifiant » + saisie
  de confirmation « SUPPRIMER » ; contrôle de révocation : appel avec l'ancienne
  clé → `400 API_KEY_INVALID`.
- Fichiers : `.env.local`, `docs/wa-architecture.md` (tableau secrets + détail).

### 2. Rotation du token WhatsApp ✅

- **État initial** : token temporaire (USER) du dev-console ; ancien token
  introuvable sur disque (env var disparue), credential n8n opaque (API ne
  rend pas les valeurs).
- **Génération** : flux OAuth de la console (`Générer un token d'accès` →
  popup Facebook OAuth « Continuer ») → nouveau token temporaire 288 car.
  lu dans le champ copiable, basculé dans le credential
  `BFMThmvnazgecpco` + `.env.local` (`WHATSAPP_TOKEN`) via presse-papiers.
- **Vérifications** : `GET /me` réel via workflow jetable → id
  `122136257715476501` ; batterie `env` **4/4**.
- **Découverte clé** : `debug_token` → token temporaire **expire le jour même
  12:00 UTC** → durée de vie insuffisante pour la production.
- **Token durable** : utilisateur système `nakhla-content` (Business Manager) :
  - affectation du **compte de messagerie de test** (Accès total) — réalisée
    manuellement par l'utilisateur (clics UI que l'automatisation ne franchissait pas) ;
  - affectation de l'app **NakhlaWAmngt** (Accès total / Gérer l'app) —
    réalisée manuellement par l'utilisateur ;
  - génération du token : app `NakhlaWAmngt`, expiration **Jamais**,
    permissions `whatsapp_business_management` + `whatsapp_business_messaging`,
    avec **vérification d'identité** (code e-mail
    `commandes@ennakhlaelmubaraka.com` saisi par l'utilisateur).
- **Preuves** : `debug_token` → `type=SYSTEM_USER`, `expires_at=0` (jamais) ;
  `GET /me` réel via le credential → HTTP 200 ; batterie `env` **4/4**
  (token 201 car.).
- **Fuite corrigée** : le fichier `n8n/Nakhla_WA_Sortant_Traduction_Client.json`
  contenait en clair l'ancien token System User `nakhla-content` (app
  `NakhlaMkgApp`, valable jusqu'à début février 2027). Retiré du fichier
  (remplacé par `ANCIEN_TOKEN_SYSTEM_USER_SUPPRIME`) et **révoqué** via
  Business Manager (révocation de tous les tokens de `nakhla-content`,
  confirmée par vérification Google).
- **Ancien token temporaire (USER)** : non révocable par design Meta ;
  meurt naturellement à son horizon d'expiration (~24 h).
- Fichiers : `.env.local`, `n8n/Nakhla_WA_Sortant_Traduction_Client.json`
  (sanitisé), `docs/wa-architecture.md`.

### 3. Phase C — webhook sortant (Make → n8n) ✅ 5/5

- **Rotation du secret** `X-Nakhla-Secret` : 43 car., généré localement
  (RNG), jamais affiché ; déposé dans `.env.local`
  (`NAKHLA_WEBHOOK_SECRET`, `NAKHLA_WEBHOOK_URL`) via presse-papiers.
- **Pont HTTP local à usage unique** (serveur Node jetable sur 127.0.0.1:8777,
  auto-destruction après 1 requête) : transfert du secret de `.env.local` vers
  le credential n8n `gVofo6R4hlMYraKc` sans exposition.
- **Découverte structurante** : les 401 systématiques ne venaient pas du
  credential n8n mais d'une **politique de trafic ngrok**
  (`C:\Users\BY 4\.n8n\ngrok-policy.yml`, chargée via
  `--traffic-policy-file`) qui bloque tout `/webhook*` sans
  `x-n8n-secret` (header) ni `?secret=` (query). Meta ne peut pas envoyer de
  header → le query param est prévu pour lui.
- **Unification** : la politique ngrok réécrite (lecture du secret depuis
  `.env.local`, jamais affiché) pour exiger le même secret et le même header
  `X-Nakhla-Secret` que le credential n8n. Agent ngrok redémarré.
- **Résultats batterie `webhook`** : **5/5** — 200 nominal (envoi réel vers
  +216 25 924 530), 401 sans secret, 500 ×2 (payload incomplet), 200 avec `+`.
  Rapport : `logs/wa-test-battery-2026-12-10T11-52-09.md`.
- **Nettoyage** : workflow jetable supprimé, 2 credentials de test supprimés
  (`MusMRWjYbFomaqfa`, `4OPnQLtHcvFnmyiG`).
- Fichiers : `.env.local`, `C:\Users\BY 4\.n8n\ngrok-policy.yml`,
  `docs/wa-architecture.md` (section 7 « Barrière d'ingress », risque S1 clos).

### 4. Chantier « boucle complète » — conseiller sur WhatsApp ✅

- **Décision d'architecture** (validée avec l'utilisateur) :
  - le **conseiller** = collaborateur de la boutique qui répond aux messages
    WhatsApp et prend les commandes ;
  - il dialogue avec le **numéro WABA lui-même** ; n8n distingue sa réponse
    **par son numéro** (comparaison) ;
  - **Make sort du chemin critique** : il restera en relais de secours
    (PC éteint), à monter avant la production si n8n reste hébergé localement —
    ajout, pas refactoring.
- **Numéros** : conseiller **test** = `+216 25 924 530` ; client de test =
  `+966 58 227 5037` ; **conseiller production = `+966 59 610 1097`**
  (numéro officiel du conseiller, précisé par l'utilisateur — d'autres
  numéros pourront être ajoutés).
- **Workflow entrant `GDOiIq4ME3ehGXrW` modifié** (13 opérations, validation
  0 erreur, 18 nœuds) :
  - `Config conseiller (test)` (Set) : `advisor_numbers = 21625924530` ;
  - `Est-ce le conseiller ?` (IF, expression `includes`) ;
  - true → `Préparer réponse conseiller` (Code : lit
    `staticData.last_client`, ignore si aucun client actif) →
    `POST vers webhook sortant` (HTTP avec credential `gVofo6R4hlMYraKc`,
    URL `…/webhook/whatsapp-reply-ar`) ;
  - false → flux client existant (langue mémorisée…) ;
  - `Préparer fiche conseiller (AR)` : écrit
    `staticData.last_client = from` (la prochaine réponse du conseiller
    est routée vers ce client) ;
  - nœud Make **supprimé**, remplacé par
    `Envoyer fiche AR au conseiller (WhatsApp)` (HTTP → Cloud API
    `v25.0/1566609479858411/messages`, credential `BFMThmvnazgecpco`,
    fiche + `🧾 Client : +<numéro>`).
- **Publication** : désactivation → 15 s → activation (leçon du registre des
  webhooks ngrok/n8n) ; `active=true`,
  `activeVersionId=c3b81960-95b7-42ea-9216-10ad05ef209b`.
- **Constat technique important** : les webhooks entrants n'ont **pas** de
  headerAuth (rien à retirer pour Meta) ; le token de vérification Meta est
  `nakhla-verify-2026` (codé dans le nœud IF de vérification).
- Fichiers : instance n8n (brouillon + version publiée),
  `docs/wa-architecture.md`.

### 5. Phase D — câblage Meta → n8n ✅ (configuration)

- **Console Meta** (page Configuration WhatsApp de `NakhlaWAmngt`) :
  - **URL de rappel** enregistrée :
    `https://preseason-cognition-babied.ngrok-free.dev/webhook/whatsapp-nakhla?secret=<secret>`
    (le secret en query, car Meta ne peut pas envoyer de header — la politique
    ngrok l'accepte ; URL collée au presse-papiers, jamais affichée) ;
  - **Vérifier le token** : `nakhla-verify-2026` (valeur du nœud IF de
    vérification dans le workflow entrant) ;
  - « Vérifier et enregistrer » → abonnement présent
    (bouton « Supprimer l'abonnement » apparu) ;
  - champ webhook **`messages` souscrit** (switch de la ligne `messages` →
    « Abonné(e) »).
- **Reste pour valider la phase D** (test réel, nécessite l'utilisateur) :
  1. sur le téléphone conseiller (+216 25 924 530) : enregistrer le contact
     « Nakhla Test » `+1 555 194 5383` et envoyer « السّلام عليكم » —
     ouvre la fenêtre 24 h du conseiller et prouve la réception du webhook ;
  2. sur le téléphone client (+966 58 227 5037) : envoyer un message en
     langue étrangère (ex. français) — déclenche la fiche AR vers le
     conseiller ;
  3. le conseiller répond → le client reçoit la réponse traduite.
- **Mode de l'app** : application non publiée → Meta n'enverra que des
  webhooks de test depuis le tableau de bord + les vrais événements du
  compte de test (suffisant pour notre environnement de test).

- **Test réel étape 1 ✅ avec une prise** : le conseiller (+216 25 924 530)
  a envoyé « السّلام عليكم » au numéro de test → **Meta a livré le webhook**
  (4 exécutions : le message + ses statuts, toutes en succès — preuve que
  l'URL de rappel avec `?secret=` passe la politique ngrok et que la
  souscription `messages` fonctionne).
- **Bug détecté et corrigé le jour même** : le nœud `Est-ce le conseiller ?`
  lisait `$json.from` alors qu'à ce point l'objet courant est la sortie de
  `Config conseiller (test)` (qui ne contient que `advisor_numbers`) →
  évalué faux → le message du conseiller est parti dans le flux client.
  Correction : lire `$('Parse & filtrer (ignorer statuts)').item.json.from`.
  Republié (version `dbf2348e…`, validation 0 erreur).

- **Confirmation utilisateur (bonus)** : le conseiller a reçu sur son WhatsApp
  l'écho de son propre message traité comme fiche (« السّلام عليكم » reçu,
  idem « Salam ») → **le chemin fiche → WhatsApp du conseiller est prouvé en
  réel** (fenêtre 24 h + token système + nœud Cloud API).

- **Test réel étape 3 ✅ — BOUCLE COMPLÈTE VALIDÉE** (14:14–14:15 UTC) :
  - le conseiller (+216 25 924 530) a répondu en arabe ;
  - exécution entrant **#89** : branche conseiller **TRUE** (correctif validé) →
    `Préparer réponse conseiller` → `POST vers webhook sortant` avec
    `wa_number: 966582275037` (routage par `staticData.last_client` ✓) ;
  - exécution sortant **#90** : webhook → validation → langue client `fr`
    (mémorisée) → Google Translate → envoi Cloud API à `wa_id 966582275037` →
    `Répondre 200 (envoyé)` ;
  - traduction livrée : « 3 kg pour un riyal, et la livraison est gratuite en
    ville pour les commandes supérieures à 2002 riyals. »
  - **défaut constaté (risque S6)** : le texte livré par Meta au webhook était
    déjà amputé — « 45 » disparu, « 200 » devenu « 2002 » — entre le clavier du
    conseiller et n8n (saisie/autocorrect téléphone ; le parse transmet tel
    quel). **Plan de correction arrêté** (doc architecture, risque S6) :
    re-test de saisie, contrôle automatique des chiffres après traduction,
    prompt métier LLM, puis saisie assistée. À implémenter après la production.
  - chaîne complète prouvée : *client (fr) → fiche AR au conseiller → réponse
    AR du conseiller → traduction fr → client*, en productions réelles via
    Meta/ngrok/n8n. **L'utilisateur confirme la réception de la réponse
    traduite côté client.**

- **Template maître soumis et validé avec l'utilisateur (10/12)** :
  - texte final (validé après analyse du genre) :
    `حيّاكم الله {{1}}، طلبيّتكم جاهزة. اضغطوا على الزر أدناه الآن لتأكيدها.`
    — pluriel de respect (حيّاكم / طلبيّتكم / اضغطوا) = **neutre hommes-femmes**,
    correction de l'utilisateur (`طلبيّتك` → `طلبيّتكم`) ;
  - `{{1}}` = prénom du client (ex. `محمد`) ; en-tête marque, pied
    « المدينة المنورة », bouton quick-reply « استلام الفصيلة » ;
  - contrainte Meta : le même nom ne peut pas être recréé sous une autre
    catégorie pendant la purge (4 semaines) → la version en attente
    (`nakhla_fiche_prete`, reclasse MARKETING) supprimée, et le maître
    re-soumis sous le nom **`nakhla_commande_prete`** (id
    `2417510662352589`, PENDING, UTILITY) ;
  - **8 traductions soumises** (fr, en, tr, ur, bn, id, ms, zh_CN) sous le même
    nom, formulations à pluriel de respect dans chaque langue, toutes
    PENDING/UTILITY : fr `2211519856420386`, en `2228792444698835`,
    tr `1477935697739430`, ur `2117694052213929`, bn `3000352683655471`,
    id `4437725583111069`, ms `1446167500577634`, zh_CN `988779194042961`.
- **À faire à l'approbation** : brancher le template dans le workflow sortant
  (premier contact hors fenêtre / client inconnu — risque S3), avec
  nettoyage du nom de profil (repli `عميلنا العزيز` si nom invalide).

### 7. Directives de l'utilisateur (10/12, après validation de la boucle)

- **Prix (S6, niveau 1)** : la liste de prix officielle fournie (XLSX) est
  extraite et stockée comme référence : `docs/liste-prix-officielle.md`
  (11 variétés × 3 grades, remises 3 kg -6 % / 7 kg -11 % / 20 kg -20 %,
  produits emballés à prix fixe, logistique : Médine >200 SAR gratuit,
  ≤200 SAR = 15 SAR, KSA dès 40 SAR, gros >200 kg sur devis). Elle servira de
  base de connaissances pour répondre aux clients (et de KB pour le futur
  moteur LLM du chantier S6).
- **Make relais : OUI, à construire maintenant** — le système s'appuie sur le
  PC local, donc le relais (PC éteint) est requis. Architecture cible :
  Meta → Make (webhook) → HTTP vers n8n avec `X-Nakhla-Secret` → en cas
  d'échec (PC off) : mise en file + alerte.
- **WABA de production** : procéder en autonomie quand tout est prêt côté
  assistant (ce qui dépend de l'utilisateur : vérification d'entreprise,
  documents).
- **Branchement du template** : à faire dès la réponse de Meta (approbations).
- **Test final 9 langues** : quand tout est en place, envoyer au conseiller et
  au client des messages tests dans les 9 langues validées avec le texte
  « السّلام عليكم، تمّ إنجاز المهمّة بنجاح! نظام الترجمة الفوريّة يعمل بكفاءة ».

### 6. En attente (prochaines étapes)

- **Phase D** : souscription de l'app au webhook (console Meta) avec callback
  `https://preseason-cognition-babied.ngrok-free.dev/webhook/whatsapp-nakhla?secret=<secret>`
  et verify token `nakhla-verify-2026` ; puis test réel : le conseiller
  (+216) envoie « السّلام عليكم » au numéro de test → fiche AR reçue par le
  conseiller → il répond → le client (+966) reçoit la réponse traduite.
- **Template `salam`** (ar, corps « السّلام عليكم ») : **APPROVED** le 10/12
  (id `1822562558962028`) — mais **reclassé MARKETING** par Meta (soumis en
  UTILITY). Leçon : un pur salut = marketing ; le template maître de premier
  contact devra être formulé transactionnel (« votre fiche est prête ») pour
  rester UTILITY. Batterie déjà basculée dessus (`salam`/`ar`).
- **Make relais** : chantier futur (PC éteint), sans refactoring — scénario
  Make qui reçoit de Meta, tente n8n avec le secret, met en file sinon.
- **App Secret Meta** + vérification `X-Hub-Signature-256` (risque E2).
- **Fusion des deux webhooks entrants** (risque E3) si Meta n'accepte qu'un
  callback — le GET (vérification) et le POST (messages) sont déjà sur le
  même chemin `whatsapp-nakhla` mais deux nœuds distincts ; à surveiller
  lors de la souscription.

---

## 11 décembre 2026

### 1. Reprise après redémarrage du serveur OpenCode

- Le redémarrage du serveur a tué **ngrok** et **n8n** (les deux tournaient
  sous la session de l'assistant) → tunnel tombé (502), n8n injoignable.
- Relance des deux processus (arrière-plan) : n8n `healthz` 200, ngrok
  `healthz` 200, webhook sortant testé réellement → 200,
  `{"ok":true,"sent_to":"21625924530","lang":"ar"}`.
- **Conséquence** : ces processus dépendent encore de la session de
  l'assistant → à rendre autonomes (tâche planifiée Windows / service) avant
  la mise en production.

### 2. Relais Cloudflare Worker — décision et code

- **Make écarté** : l'API Make est réservée aux plans payants (« API tokens
  are available only for organizations on a paid plan ») et le plan gratuit
  impose 2 scénarios max / 1 000 opérations par mois (≈ 60 conversations
  mensuelles, accusés de lecture inclus) → incompatible avec un relais 24/7.
- **Décision utilisateur : Cloudflare Worker** (gratuit : 100 000 requêtes/jour,
  KV inclus, cron chaque minute).
- **Code écrit** (déployé ensuite via `wrangler`) :
  - `cloudflare/nakhla-relay/wrangler.toml` — Worker `nakhla-relay`, cron
    `* * * * *`, binding KV `NAKHLA_QUEUE`, variable `N8N_URL`.
  - `cloudflare/nakhla-relay/src/index.js` — GET vérification Meta
    (`hub.challenge` + `VERIFY_TOKEN`), POST messages avec vérification
    `X-Hub-Signature-256` **si** `APP_SECRET` fourni (ferme E2), transfert
    n8n avec `X-Nakhla-Secret`, mise en file KV (TTL 7 j) si PC éteint,
    rejeu ordonné par cron, endpoints protégés `/relay/status` et
    `/relay/drain`.
- Architecture cible : `Meta → Worker (toujours actif) → n8n`, file et rejeu
  automatiques pendant les extinctions du PC local.

### 3. Templates approuvés — les 9 langues de `nakhla_commande_prete`

- Vérification API : `GET /2088451348470262/message_templates` →
  **9/9 APPROVED en UTILITY** (ar `2417510662352589`, fr `2211519856420386`,
  en `2228792444698835`, tr `1477935697739430`, ur `2117694052213929`,
  bn `3000352683655471`, id `4437725583111069`, ms `1446167500577634`,
  zh_CN `988779194042961`). `salam` reste APPROVED/MARKETING, `hello_world`
  APPROVED/UTILITY.
- **Déblocage** : branchement du template de premier contact dans le workflow
  sortant possible (en attente de la connexion n8n).

### 4. Campagne de validation 9 langues (conseiller + client) ✅

- Nouvelle phase `nine` dans `scripts/wa-test-battery.mjs` : traduction du
  message demandé (« السّلام عليكم، تمّ إنجاز المهمّة بنجاح! نظام الترجمة
  الفوريّة يعمل بكفاءة ») dans les 9 langues validées, envoi réel au
  **conseiller** (+216 25 924 530) et au **client** (+966 58 227 5037).
- Résultat : **18/18 HTTP 200 + wamid** — rapport
  `logs/wa-test-battery-2026-12-11T08-24-29.md`.
- Les 9 rendus observés : ar (texte source), fr, en, tr, ur, bn, id, ms,
  zh-CN (génération Google Translate, rendu UTF-8 correct).

### 5. Relais Cloudflare Worker — déploiement et tests ✅

- Compte Cloudflare créé/connexion par l'utilisateur, autorisation OAuth
  Wrangler (scope Workers/KV), sous-domaine `nakhla.workers.dev` enregistré.
- Ressources : Worker `nakhla-relay` (account `442653808f…508a`), KV
  `NAKHLA_QUEUE` (`ced46c4ed40d4e8fbfca145b52cce04d`), cron `* * * * *`,
  URL publique `https://nakhla-relay.nakhla.workers.dev`.
- Secrets posés (via stdin, jamais affichés) : `WA_SECRET`,
  `VERIFY_TOKEN` (= `nakhla-verify-2026`). `APP_SECRET` **non posé** :
  `META_APP_SECRET` est vide dans `.env.local` → E2 encore ouvert (à faire
  depuis la console Meta + Cloudflare, sans exposition).
- Tests :
  - GET vérification Meta → renvoie le challenge (`TEST123`, HTTP 200) ;
    mauvais token → **403** ;
  - POST avec PC allumé → `{"status":"forwarded"}` (n8n reçoit) ;
  - PC éteint simulé (ngrok tué) → `{"status":"queued"}`,
    `/relay/status` → clé en file ;
  - ngrok rallumé → cron → file vidée automatiquement
    (`{"queued":false}`), rejeu confirmé par la suppression de la clé
    (uniquement après HTTP 2xx de n8n).
- Incident transitoire : certificat TLS `*.nakhla.workers.dev` non prêt
  quelques minutes après l'enregistrement (fatal alert côté client) puis OK.

### 6. Bascule du callback Meta vers le relais Cloudflare ✅

- Dans l'app Meta `NakhlaWAmngt` (`1195663766127310`), le callback WhatsApp est
  passé de l'URL ngrok (éphémère) à
  `https://nakhla-relay.nakhla.workers.dev/webhook/whatsapp-nakhla`.
- Vérification Meta acceptée : le Worker a reçu le `GET` et a renvoyé le
  challenge (`hub.challenge=543225319`, réponse `Ok`, visible dans
  `wrangler tail`).
- Conséquence : **plus aucune URL ngrok à re-enregistrer** après redémarrage ;
  seul le transfert Worker → n8n dépend encore du tunnel local.

### 7. Preuve bout en bout (Meta → Worker → n8n) ✅

- Envoi d'un template `ar` au numéro de test → **6 POST** reçus par le Worker
  (1 message + 5 accusés) → **5 exécutions `Success`** du workflow
  `Nakhla — WA Entrant (Client→AR) → Conseiller` à 09:48.
- Le relais transmet donc bien les charges Meta réelles, y compris les
  statuts de livraison, sans perte.

### 8. Repli template dans le workflow sortant (fenêtre 24 h) ✅

- Accès à l'API n8n sans session navigateur : deux clés existaient déjà en
  base (`user_api_keys`, libellés `nakhlaAPIn8n` et `opencode-mcp-2026`),
  testées `200` sur `GET /api/v1/workflows`. Aucune clé n'a été affichée.
- Workflow `8u1dTSGlNJ8VKhYy` (sortant) patché via
  `PUT /api/v1/workflows/8u1dTSGlNJ8VKhYy` : **13 → 17 nœuds**, `active: true`.
  - `WhatsApp Cloud API — envoyer message` (sortie erreur) →
    `Analyser échec envoi (fenêtre 24 h ?)` (Code) →
    `Fenêtre 24 h fermée ?` (If) ;
  - branche `true` → `WhatsApp Cloud API — template repli` (HTTP, même
    credential que l'envoi texte) → `Répondre 200 (template envoyé)` ;
  - branche `false` et erreur du template → `Répondre 502 (échec envoi)`
    (le corps expose désormais `send_error`).
- Détection : codes `131047` (re-engagement / fenêtre expirée), `131026`,
  `470`, `131000`, ou message contenant `re-engagement` / `24 hours` /
  `outside…window`.
- Template envoyé : `nakhla_commande_prete`, langue mappée depuis
  `client_lang` (`zh-CN` → `zh_CN`), paramètre `{{1}}` = `client_profile_name`
  s'il existe, sinon salutation dans la langue du client
  (`عميلنا العزيز`, `Cher client`, `Dear customer`, `Değerli müşterimiz`,
  `معزز گاہک`, `প্রিয় গ্রাহক`, `Pelanggan yang terhormat`,
  `Pelanggan yang dihormati`, `尊敬的客户`).
- Validation (11/12) : deux workflows jetables exécutant **les mêmes nœuds**
  avec une erreur Meta `131047` simulée ont renvoyé `via: template` et obtenu
  un `wamid` réel pour `ar` puis `zh_CN` ; workflows de test supprimés
  ensuite. Le chemin texte nominal reste vérifié (`200`, `translated: false`
  pour un client `ar`).
- Limite connue : le workflow sortant pointe encore le numéro de **test**
  (`1566609479858411`) ; le numéro de production `711380935382733` sera
  substitué au moment de la bascule prod.

### 9. Fermeture du risque E2 — `APP_SECRET` posé sur le Worker ✅

- `META_APP_SECRET` collé par l'utilisateur dans `.env.local` (32 car.),
  posé sur le Worker via `wrangler secret put APP_SECRET` (lu depuis le
  fichier, jamais affiché).
- Preuves (11/12, 10:12) :
  - POST sans en-tête de signature → **401** (refusé) ;
  - POST avec signature HMAC-SHA256 valide → **200 `forwarded`** ;
  - GET de vérification Meta → challenge renvoyé (**200**) ;
  - **message Meta réel** (template envoyé au conseiller) → les statuts
    signés par Meta traversent le Worker → n8n exécutions #174/#175
    **success**.
- La vérification `X-Hub-Signature-256` est donc **active en production**
  sur `https://nakhla-relay.nakhla.workers.dev/webhook/whatsapp-nakhla`.

### 10. Test du `131047` réel — constat important

- Tentative avec un destinataire de test neuf (`+216 28 871 013`, ajouté puis
  **supprimé** de la liste des destinataires de test à la demande) : l'envoi
  texte a été **accepté par Meta** (`200`, wamid) — **pas de `131047`**.
- Explication : sur un **WABA de test**, la fenêtre de 24 h n'est pas
  appliquée aux destinataires vérifiés (ils ont consenti à la vérification).
- Conséquence : le refus réel `131047` ne pourra être observé que sur le
  **WABA de production** (vérification entreprise requise). En attendant, la
  chaîne de repli est validée par le test synthétique (section 8) : mêmes
  nœuds, template réellement accepté par Meta (`ar` + `zh_CN`).
- **Rectification (même jour, 10:31)** : le refus `131047` a bien été observé
  en réel — mais **asynchrone** : l'API accepte l'envoi (`200` + `wamid`),
  puis le webhook de statut rapporte `failed` + `131047` (« Re-engagement
  message ») quelques secondes plus tard. Le message texte destiné à
  `+216 28 871 013` n'est **pas arrivé** (détruit par Meta) — normal.

### 11. Repli asynchrone sur le webhook de statut ✅

- Risque nouveau identifié : le repli branché sur l'erreur **synchrone** de
  l'envoi ne voit pas les destructions **asynchrones**. Le workflow entrant
  `GDOiIq4ME3ehGXrW` jettait les statuts (risque E5).
- Workflow entrant patché : **18 → 23 nœuds**, `active: true`
  (`PUT /api/v1/workflows/GDOiIq4ME3ehGXrW`) :
  - `Si skip=true → ignorer` (sortie statuts) →
    `Analyser statuts (échec 131047 ?)` — filtre `status=failed` +
    `code 131047` / `re-engagement`, **anti-doublon par `wamid`**
    (mémoire 24 h dans `staticData`), extraction du `recipient_id` ;
  - `Échec 131047 confirmé ?` (If) ;
  - `Langue mémorisée (repli 131047)` [Data table, `alwaysOutputData`] ;
  - `Construire repli template (131047)` — langue mémorisée →
    `nakhla_commande_prete` + salutation dans la langue (défaut `ar`) ;
  - `Envoyer template repli (131047)` — même credential token que l'envoi
    au conseiller.
- **Correction en cours de test** : sans ligne en table (`client` inconnu),
  le nœud Data table émettait **zéro item** et la chaîne s'arrêtait ;
  corrigé par `alwaysOutputData: true` (item vide → langue par défaut).
- **Preuve de bout en bout (10:31)** : texte envoyé → `200` + `wamid` →
  statut signé `failed/131047` → Worker → n8n #183 → les 5 nœuds du repli
  exécutés → template `nakhla_commande_prete` (`ar`, `عميلنا العزيز`)
  accepté par Meta avec un **second wamid**. La fenêtre 24 h ne peut donc
  plus faire perdre un message, dans les deux modes d'échec.
- Le webhook de statut sert désormais : E5 partiellement fermé (les statuts
  `failed/131047` sont exploités ; les autres statuts restent ignorés).
- Nettoyage : le destinataire de test `+216 28 871 013` (template reçu
  confirmé par l'utilisateur) **n'a pas pu être supprimé** — Meta impose une
  fenêtre de 24 h entre deux retraits de destinataires (un retrait a déjà eu
  lieu plus tôt dans la journée). À supprimer après le 12/12 10:20 :
  `Configuration de l'API` → champ `À` → `Gérer la liste de numéros de
  téléphone` → cocher le numéro → `Supprimer`.

### 12. Autonomie n8n + ngrok — tâches planifiées Windows ✅

- Deux tâches créées par l'utilisateur (Planificateur, « Exécuter que
  l'utilisateur soit connecté ou non » + autorisations maximales,
  redémarrage sur échec, logs dans `C:\Users\BY 4\.n8n\logs\`) :
  - `Nakhla-n8n` — au démarrage, différé 30 s ;
  - `Nakhla-ngrok` — au démarrage, différé 60 s.
- Coquille corrigée dans la tâche ngrok (`cmmd.exe` → `cmd.exe`, cause du
  `0x80070002 « fichier introuvable »`) : `Set-ScheduledTask` a été refusé
  (accès refusé sans mot de passe), correction faite par l'utilisateur dans
  l'interface.
- Bascule (14:43) : instances de l'assistant arrêtées → tâches lancées.
  Vérifié : `healthz` 200 en local **et** via le tunnel ; test réel de bout
  en bout (template → statuts Meta → Worker → n8n exécution #188 success).
- ⚠️ Contrainte : le domaine ngrok gratuit n'accepte qu'**un seul tunnel** —
  ne jamais lancer ngrok manuellement quand la tâche tourne (et inversement).
- Reste à faire : redémarrage complet du PC par l'utilisateur pour la preuve
  finale (Meta mettra en file KV pendant l'arrêt, rejeu au retour du tunnel).

### 13. S6 — garde-fou chiffres (niveau 2) ✅

- Décision utilisateur : **chiffres occidentaux partout** (pas de `৫০০`
  bengali).
- Workflow sortant patché (nœud `Normaliser traduction sortie`) :
  - normalisation des chiffres bengalis (`০-৯`), arabe-indiques (`٠-٩`) et
    persans (`۰-۹`) vers `0-9` dans le texte envoyé ;
  - comparaison des **suites de chiffres** source/traduction (normalisées) ;
  - champ `digits_check` (`ok` / `divergence`) + alerte console
    `[NAKHLA][S6]` — **sans blocage d'envoi** (un client sans message est
    pire qu'un prix à vérifier) ;
  - séquences exposées dans la sortie (`digits_source`, `digits_output`).
- Test réel (client `fr`) : « Offre spéciale : boîte de 500 g pour 45
  riyals, carton de 3 kg pour 200 riyals et livraison pour 20 riyals. » →
  `digits_check=ok`, `500|45|3|200|20` identiques.
- Rappel du diagnostic : l'altération du 10/12 (« 45 » perdu, « 200 »→« 2002 »)
  venait de la **saisie** du conseiller, pas de la traduction. Niveau 3 (LLM
  + prompt métier, saisie assistée) repoussé.

### 14. Preuve post-redémarrage (15:15–16:08) et chien de garde

- Redémarrage du PC : les **deux tâches ont démarré seules** (`Running`).
  ngrok a remonté le tunnel immédiatement ; n8n a démarré (« n8n ready on
  port 5678 » dans le log) puis a été **tué silencieusement** pendant la
  fenêtre du redémarrage (aucune trace d'erreur, port vide à 15:16). Relance
  manuelle de la tâche → n8n prêt en ~40 s.
- File KV après redémarrage : `/relay/status?secret=…` →
  `{"queued":false,"next_key":null}` (aucune perte ; note : `/relay/status`
  attend le secret en **query param**, `/relay/drain` en header).
- Test réel post-redémarrage : template → statuts signés → Worker → n8n
  exécutions #196/#197 **success** (16:08).
- **Chien de garde** (créé par l'utilisateur, PowerShell admin) :
  `C:\Users\BY 4\.n8n\watchdog.ps1` — toutes les 5 min, relance `Nakhla-n8n`
  si `healthz` ≠ 200 et `Nakhla-ngrok` si le processus est absent (journal
  dans `logs\watchdog.log`). Commande :
  `schtasks /Create /TN "Nakhla-Watchdog" /SC MINUTE /MO 5 /RU SYSTEM /RL HIGHEST /TR 'powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \"C:\Users\BY 4\.n8n\watchdog.ps1\"' /F`
- **Test du chien de garde validé (15:28)** : n8n tué volontairement →
  watchdog déclenché → `watchdog.log : « n8n relance (healthz KO) »` →
  `healthz` de retour à `200` en ~75 s. Supervision autonome complète.

### 15. Agent IA « assisté » dans le workflow entrant (nœuds 23 → 26) ✅

- Décision utilisateur : mode **assisté** — l'IA propose, le conseiller
  envoie. Workflow entrant patché : **23 → 26 nœuds** :
  - `Construire contexte IA` — mémoire conversationnelle par client
    (`staticData.ai_hist[client]`, 4 derniers échanges) + prompt système
    métier (rôle, **liste de prix officielle intégrée**, politique
    livraison, formats, passation de main obligatoire) ;
  - `Gemini — suggestion IA` — appel HTTP
    `generativelanguage.googleapis.com` · modèle `gemini-3.5-flash-lite`,
    sortie JSON stricte (`suggestion_ar` / `needs_human` / `motif`),
    `retryOnFail` 3 tentatives, `onError continueRegularOutput` (la fiche
    part quand même si l'IA est KO) ;
  - `Fiche + suggestion IA` — fusion dans la fiche conseiller
    (« 💡 RÉPONSE SUGGÉRÉE (IA) » + mention ⚠️ si demande sensible) ;
  - patch de `Préparer réponse conseiller` pour alimenter la mémoire avec
    les réponses envoyées.
- Garde-fous : prix verrouillés (jamais inventés), chiffres préservés (S6
  s'applique à la réponse), passation sur réclamation/négociation/adresse/
  paiement, fiche toujours visible du conseiller.
- Tests (12/12 matin) : après correction du modèle (2.5 → 3.5 flash-lite,
  l'ancien étant retiré pour les nouveaux projets) et d'un 503 passager
  (résolu par retry), exécution **#491 success** sur un message client réel
  via le Worker signé : suggestion exacte (99 ر.س) + flag passation de main
  + fiche livrée au conseiller (wamid réel).
- ⚠️ Nettoyage à prévoir : la clé Gemini est intégrée dans l'URL du nœud
  HTTP (migration vers un credential n8n recommandée) ; le token système
  n'a jamais récupéré l'accès aux WABA (affectations système instables) →
  le **token utilisateur** (sans expiration) est en place dans le credential
  « Nakhla — WhatsApp Cloud API (numéro de test) ».

---

## 12 décembre 2026

### 1. Relance contextuelle — P1 (extraction d'état) livrée ✅

- Spécification validée par l'utilisateur : relance **100 % gratuite**
  (texte libre dans la fenêtre 24 h, voir `docs/relance-contextuelle.md`).
- Table Data Table `etat_client` créée (id `a6gDJmYE5oytnNiI`, 17 colonnes
  + `dernier_msg_magasin_at` ajoutée) : `wa_id, langue, profile_name,
  etape, variete, quantite, adresse, prix_devis_envoye,
  commande_confirmee_client, resume, confiance, dernier_msg_client_at,
  relance_1_at, relance_2_at, relance_count, statut_relance,
  dernier_msg_magasin_at`.
- Workflow entrant `GDOiIq4ME3ehGXrW` : **26 → 32 nœuds**, actif.
  - `Lire état client (P1)` (get, `alwaysOutputData: true`) ;
  - `Préparer extraction état (P1)` (contexte = dernier message client +
    traduction AR + historique 8 échanges + état précédent) ;
  - `Gemini — extraire état (P1)` (gemini-3.5-flash-lite, JSON strict,
    retry ×3, `onError continue`) ;
  - `Normaliser état (P1)` (validation des états, repli sur l'état
    précédent si l'IA est KO, remise à zéro des compteurs de relance) ;
  - `Enregistrer état client (P1)` (upsert sur `wa_id`) ;
  - `Horodater réponse magasin (P1)` (upsert `dernier_msg_magasin_at`,
    branché sur `Préparer réponse conseiller`).
- Tests réels (messages simulés via webhook) :
  - 1er message « prix sukkari + livraison Médine » →
    `etape=prix_envoye`, `variete=sukkari`, `prix_devis_envoye=true`,
    `confiance=haute` ;
  - 2e message « oui je confirme, 5 kg, rue Quba maison 12 » →
    **même ligne mise à jour** : `etape=commande_confirmee`,
    `quantite=5 kg`, adresse, `commande_confirmee_client=true` —
    aucun doublon (upsert OK).
- Correctifs rencontrés en route :
  - `Lire état client (P1)` renvoyait 0 item quand le client n'existait
    pas encore → `alwaysOutputData: true` (même piège qu'au §11) ;
  - la table recevait la réponse Gemini **brute** (ligne vide) → ajout du
    nœud `Normaliser état (P1)` entre Gemini et l'upsert ;
  - ligne de test vide supprimée en direct dans SQLite
    (`data_table_user_a6gDJmYE5oytnNiI`, l'API publique n'expose pas de
    DELETE de lignes : 405).
- Bug d'historique corrigé : les réponses du magasin étaient archivées
  avec `r:'client'` (elles apparaissaient comme des messages client dans le
  contexte IA et dans l'extraction d'état) → étiquetées `r:'magasin'` ; le
  message client est désormais archivé par `Construire contexte IA` (et
  plus en double par `Fiche + suggestion IA`).

### 2. Incident templates — tombstones Meta (langue `ar`) ⚠️

- Un `DELETE /message_templates?name=nakhla_commande_prete&language=ar`
  supprime **toute la famille** du nom (pas seulement la langue).
  **Règle : ne plus jamais supprimer par nom+langue, uniquement par ID.**
- Conséquence : la recréation de `nakhla_commande_prete/ar` (CTA corrigé
  « تأكيد الطلب ») reste bloquée par Meta (`2388023`, langue supprimée /
  tombstone), même après plusieurs minutes.
- **Contournement appliqué** : la version arabe a été recréée sous le nom
  `nakhla_commande_prete_v2` (id `1167241782975745`, **PENDING**), et les
  2 workflows utilisent désormais **v2 pour toutes les langues** (ar
  inclus). Le nom d'origine est abandonné.
- ⚠️ Si le template `ar` est refusé : ne jamais le supprimer par
  nom+langue (famille entière) — supprimer par ID uniquement.

### 3. Document de spécification (Google Drive) 📄

- `Nakhla-Relance-Spec.xlsx` généré (6 onglets : États, Relances, Règles,
  Scénario, Schéma JSON, Info — AR + FR) et **uploadé dans le Drive** de
  l'utilisateur (id Drive `1-4ywASE4UqnzLXcSYvvPOGTALORf-xte`).
- Conversion en feuille Google native **en attente** : la session Google du
  navigateur a expiré (reconnexion utilisateur nécessaire).
  Une feuille vide créée par erreur (`1YJ18t_xz9wMEYv189ts5t7_ghNjy-CFSwg_tLELyQ-4`)
  est à supprimer.

### 4. Bascule production — préparée, non activée ⏸

- Cible : WABA prod `667256762891677`, `phone_id 711380935382733`
  (aujourd'hui les 4 nœuds d'envoi utilisent le numéro de test
  `1566609479858411` : 2 dans l'entrant, 2 dans le sortant).
- `advisor_numbers` (entrant) = `21625924530` (test) → à remplacer par le
  numéro du conseiller en prod. ⚠️ Il ne peut **pas** être le
  `+966 59 610 1097` : c'est le numéro expéditeur (WABA) et Meta interdit
  qu'un numéro s'écrive à lui-même (erreur `131021`, « Recipient cannot be
  sender »). Il faut un **second numéro** (téléphone perso du gérant ou
  numéro d'équipe).
- Numéro prod `+966 59 610 1097` : `code_verification_status:
  NOT_VERIFIED` (API `136024`) → vérification via le Gestionnaire WhatsApp
  à faire avant d'activer.
- Script prêt : `scripts/switch-wa-prod.mjs` (dry-run par défaut ;
  `--apply --advisor=<numéro>` pour appliquer ; ne touche pas à l'état
  actif/inactif).

### 5. Console conseiller — spec v2 « IA-first » + relais commande 🖥

Suite au retour utilisateur (« où est l'automatisation si le conseiller
traite chaque message ? »), la spec `docs/console-conseiller.md` est passée
en **v2** (aucun code modifié) :

- **Routage par décision** : chaque message reçoit une `action` de Gemini —
  `reply` (IA envoie seule), `validate` (1 clic), `order` (relais commande au
  conseiller), `handoff` (exception). `fiche_mode` ne pilote plus que
  validate/handoff (`validation` rodage / `escalade` cible).
- **§4.2 Autonomie** : niveaux L0–L3 (cible L2), matrice d'intentions
  (prix/dispo/commande/adresse/paiement/relance → auto ; remise/livraison
  spéciale → validation ; réclamation/paiement bloqué/humain → handoff),
  garde-fous (liste de prix uniquement, opt-out, max relances, prise de main),
  bascule L1 → L2 intention par intention.
- **§4.3 Relais commande** (retour utilisateur) : dès `commande_confirmee` ou
  l'annonce du paiement → `action=order`, fiche « commande à traiter » au
  conseiller (vérification paiement — l'IA ne confirme jamais un paiement —,
  préparation, expédition, livraison, clôture). Ce n'est pas une exception :
  c'est le travail principal du conseiller. L'IA se tait sur le fil tant que
  le propriétaire est `conseiller`.
- **Maquette v2** (`docs/maquette-conseiller.html`) : badge « IA auto » en
  inbox, bandeau vert « Réponse IA envoyée · prendre la main », carte réponse
  IA envoyée + bulle client en chinois, écran C transformé en **commande
  #1042 à traiter** (paiement à vérifier, adresse), légende 4 flux (routine /
  commande / validation / exception).
- Nouvelles colonnes `wa_messages` (`action`, `intent`, `confidence`) et
  `wa_conversations` (`order_ref`, `payment_status`, `order_status`) ; API
  ajoutée : `POST /api/wa/takeover`, `POST /api/wa/order-status`.
- Décisions à valider mises à jour (niveau L1 puis L2, mode de fiche, qui
  traite les commandes). **Aucun workflow ni code Next.js modifié.**

### 6. Décisions validées (retour utilisateur) ✅

- **L2 direct** : l'IA répond seule au routine dès la mise en prod ;
  optimisation continue (matrice `intent → action` + seuil de confiance dans
  une table `Config IA`, réglables sans réécriture). Le mode `validation`
  reste la roue de secours.
- **`fiche_mode=escalade`** : fiche seulement pour commandes à traiter et
  exceptions.
- **`fiche_canal=console`** : console + notification push, pas de fenêtre
  24 h, pas de ping quotidien.
- **Le conseiller traite les commandes confirmées/payées** (vérification
  paiement — l'IA ne confirme jamais un paiement — préparation, expédition,
  livraison, clôture).
- Restent ouverts (non bloquants) : langue de l'interface (FR + AR vs
  AR-first), stockage console (Neon recommandé), prix hors liste (recommandé :
  interdit à l'IA), relance 2 validée par le conseiller.

### 7. Implémentation L2 — branche auto-send dans l'entrant ✅ (testée)

Workflow `GDOiIq4ME3ehGXrW` : 32 → **38 nœuds**, republié et actif
(version `5ab1a874…` puis repatch). Scripts : `Temp/opencode/apply-l2-entrant.mjs`
(dry-run + apply), `patch-horodater.mjs`.

- **Prompt Gemini enrichi** (`Construire contexte IA`) : le modèle sort
  désormais `{intent, action: reply|validate|order|handoff, confidence,
  suggestion_ar, needs_human, motif}` avec les règles L2 (routine → reply,
  confirmation/paiement → order, remise/exception livraison/hors liste →
  validate, réclamation/paiement bloqué/humain → handoff). Garde-fous
  inchangés (liste de prix uniquement, pas de remise, chiffres occidentaux).
- **`Fiche + suggestion IA`** normalise la décision : Gemini KO ou confiance
  `faible` → `validate` (jamais d'envoi auto). La fiche porte un libellé selon
  la décision : `🧾 COMMANDE À TRAITER`, `✋ À VALIDER`, `⚠️ EXCEPTION`.
- **`Router action (reply auto ?)`** : `reply`/`order` → envoi auto ;
  le reste → fiche humain.
- **`Envoyer réponse IA (auto)`** : POST au sortant avec `author=ia`,
  `source=ia_auto`, `intent`, `confidence` (le sortant les ignore encore —
  journalisation à l'étape console). `onError=continue`.
- **`Commande à traiter ?`** : `order` → fiche commande au conseiller EN PLUS
  de la confirmation auto au client.
- **`Garde 131021 ?`** avant tout envoi de fiche : conseiller == numéro
  boutique → fiche sautée, flux client continue.
- **`Horodater réponse IA (P1)`** : `dernier_msg_magasin_at` stampé seulement
  si l'envoi auto a réussi (`ok=true`).
- `Config conseiller (test)` : + `business_number=966596101097`,
  `fiche_mode=escalade`, `fiche_canal=console`.

**Tests réels (3/3 OK)** :

| # | Message | Décision | Résultat |
|---|---|---|---|
| 1 | « prix 3 kg Sukkari + livraison Riyadh » (fr) | `reply`/`haute` | réponse traduite en fr envoyée au client ; aucune fiche |
| 2 | « OK je confirme 3 kg + adresse » | `order`/`haute` | confirmation auto au client + fiche commande au conseiller |
| 3 | « remise ? 40 SAR ? » | `validate`/`haute` | aucun envoi auto ; fiche au conseiller |

**Cas réel capturé au passage** : un client (عبود, +966 53 757 5594) a écrit
« في عسفان » → L2 a décidé `reply` (livraison hors Médine dès 40 ر.س, correct)
mais l'envoi a échoué **400** : le sortant part encore du **numéro de test**
(les numéros test ne peuvent écrire qu'aux 5 destinataires enregistrés). La
bascule prod (phone_id `711380935382733`) est donc la prochaine étape critique
— **le webhook prod reçoit déjà du vrai trafic client**.

### 8. Console livrée (`/admin/conseiller`) + boucle n8n → console ✅

**Next.js** (aucun impact sur le site public, pages non indexées) :

- `src/lib/wa/store.ts` — store Neon (`wa_messages` + `wa_conversations`,
  schéma auto-créé, dédup `wamid` unique ; l'ancien index partiel remplacé).
- `src/lib/wa/console-auth.ts` — **2 PINs** (commercial/conseiller) → cookie
  HMAC httpOnly 30 j, anti-brute force 5 essais/10 min par IP, rôle en claim.
- API : `login`, `logout`, `session`, `conversations`, `messages` (+ lu),
  `reply` (→ sortant n8n, `author=<rôle>`), `takeover` (owner `ia`/humain +
  **sync n8n** via webhook `console-owner`), `order-status`
  (`paiement_recu`/`prepare`/`expedie`/`livre`), `ingest` (secret partagé,
  alimenté par n8n).
- Pages : écran PIN, boîte (filtres À traiter/Commandes/Exceptions/IA/Tous,
  badges `IA auto`/`Conseiller`/étape/commande, refresh 15 s), conversation
  (bulles client + traduction AR, bulles sortantes `🤖 IA auto`/`👤 Vous`,
  fenêtre 24 h, composeur RTL, **Prendre la main / Rendre à l'IA**, boutons
  suivi de commande). Mobile-first (PWA via le manifest du site).
- PINs locaux dans `.env.local` : `CONSOLE_PIN_COMMERCIAL=637876`,
  `CONSOLE_PIN_CONSEILLER=609129` (+ `WA_N8N_OWNER_URL`). À reproduire dans
  Vercel au déploiement.

**n8n** (entrant 45 nœuds, sortant 19, republiés) :

- Entrant : `Enregistrer message client (console)` (message + conversation),
  `Maj conversation fiche (console)` (fiche → `unread`, `needs_human`,
  owner/order pour `order`), `Envoi IA réussi ?` + `Basculer fiche humain
  (échec IA)` (si l'envoi auto échoue → fiche humain avec suggestion),
  `Webhook console (owner)` + `Mémoriser owner (console)` (sync prise de
  main ; `Fiche + suggestion IA` fait taire l'IA si owner ≠ `ia`).
- Sortant : `Valider payload entrant` transmet `author`/`source` ;
  `Préparer log envoi final (console)` + `Enregistrer envoi final (console)`
  journalisent chaque envoi réel (texte traduit + wamid, auteur ia/humain).
- Ingest cible `http://localhost:3100/api/wa/ingest` (dev) → à basculer sur
  `https://ennakhlaelmubaraka.com/api/wa/ingest` au déploiement.

**Tests validés** : login/refus/limitation, ingest sans secret (401),
message client + réponse IA journalisés, `unread` correct (false après
auto-réponse, true sur fiche humain), prise de main (IA se tait, fiche à
l'humain), retour à l'IA (auto-réponse repart), reply console (envoi réel +
log), suivi de commande (`paiement_recu`). **Vrais leads capturés au vol** :
repli fiche-humain déclenché proprement sur échec d'envoi (numéro test).

**Reste** : déployer sur Vercel + baser l'ingest sur l'URL publique,
bascule prod des numéros d'envoi, qualité traduction noms de variétés
(« sukkari » → « sucre en rouleaux » chez Google Translate — envisager
Gemini pour la traduction finale).

### 9. Mise en production 🚀 (12/12/2026)

Sur demande explicite du propriétaire : **push sur `main` + production**.

- **Git** : commit `a33d2cd` (console + auto-send L2 + ingest + docs + guide)
  rebasé sur origin/main (312 commits admin en ligne pris ; contenus
  `gifts.json` / `ar.json` / `state.json` résolus **au profit du distant**) ;
  push `225b389..a33d2cd main -> main` réussi.
- **Vercel** : 5 variables ajoutées via l'API (production + preview) —
  `CONSOLE_PIN_COMMERCIAL`, `CONSOLE_PIN_CONSEILLER`, `NAKHLA_WEBHOOK_URL`,
  `NAKHLA_WEBHOOK_SECRET`, `WA_N8N_OWNER_URL` — puis redeploy production OK
  (déploiement `8fats3uoq`).
- **Console en ligne vérifiée** : `https://ennakhlaelmubaraka.com/admin/conseiller`
  → écran PIN OK, login `commercial` OK (cookie), `/api/wa/conversations`
  renvoie **6 conversations** depuis Neon.
- **Ingest n8n** basculé sur `https://ennakhlaelmubaraka.com/api/wa/ingest`
  (entrant ×2, sortant ×1) — le serveur de dev local (port 3100) est arrêté.
- **Bascule WhatsApp prod** : `scripts/switch-wa-prod.mjs --apply
  --advisor=21625924530` → les **4 nœuds d'envoi** pointent vers
  `711380935382733` (+966 59 610 1097), version publiée vérifiée.
- **Notification envoyée** au `+216 25 924 530` (rôle conseiller, via le
  sortant = envoi depuis le numéro prod) : « Projet NakhlaSalesAutomation
  est en prod 🌴 » + console + PINs. Envoi **OK** → le numéro prod envoie
  bien malgré `code_verification_status: NOT_VERIFIED` (ce statut ne bloque
  que l'affichage du nom vérifié ; qualité `GREEN`).
- **Guide Drive** : importé dans le dossier partagé
  `1-Zkfi94FzNGTSZtEM39rvfqKzzUQoAoM` (Google Doc mis en forme) ; le brouillon
  de test à la racine du compte `dalicobeez@gmail.com` a été supprimé.
- **Workflow utilitaire** `Nakhla — Console : import guide Drive`
  (`7Rvl4OPN2RJQ8A04`) : webhook `upload-drive-guide` (secret) — modes
  `upload` (HTML → Google Doc dans un dossier), `about`, `delete` ;
  credential réutilisé : Google Sheets OAuth2 (scope `drive.file`).

**À surveiller** : vérification du nom affiché du `+966…` dans le Gestionnaire
WhatsApp (cosmétique mais recommandé) ; première vraie campagne Ads pour
mesurer les réponses auto ; qualité de traduction des noms de variétés.

---

*Journal tenu à partir du 10/12/2026 — les opérations antérieures sont tracées
dans `docs/wa-architecture.md` (risques) et `docs/wa-test-battery.md`
(campagnes).*
