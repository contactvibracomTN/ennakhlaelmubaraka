# Batterie de tests WhatsApp — Nakhla

Référence pour valider la chaîne WhatsApp complète : envoi Cloud API, workflow
n8n sortant, traduction AR → langue client, et workflow entrant.

Moteur exécutable : [`scripts/wa-test-battery.mjs`](../scripts/wa-test-battery.mjs).

---

## 1. Prérequis

| Élément | Valeur utilisée en test |
|---|---|
| Numéro émetteur | `+1 555-194-5383` (Meta test number) |
| `phone_number_id` | `1566609479858411` |
| WABA de test | `2088451348470262` |
| Destinataires autorisés | `+966 59 610 1097`, `+966 58 227 5037`, `+216 25 924 530` |
| Workflow sortant | `8u1dTSGlNJ8VKhYy` — *Nakhla — WA Sortant* |
| Workflow entrant | `GDOiIq4ME3ehGXrW` — *Nakhla — WA Entrant* |
| Langues du système | `ar`, `fr`, `en`, `ur`, `tr`, `bn`, `id`, `ms`, `zh-CN` |

Le token de test expire en **24 h**. Le workflow n8n actif l'utilise directement :
passé ce délai, les envois échouent avec `401` sans autre avertissement.

---

## 2. Lancer la batterie

```bash
# 1. Contrôles d'environnement (token, numéro, destinataires)
node scripts/wa-test-battery.mjs env

# 2. Matrice de traduction, sans envoyer de message
node scripts/wa-test-battery.mjs translate

# 3. Envoi réel : template + texte dans les langues demandées
node scripts/wa-test-battery.mjs send --langs=all --to=21625924530

# 4. Cas d'erreur du canal (message trop long, destinataire inconnu, mauvais numéro)
node scripts/wa-test-battery.mjs limits

# 5. Workflow n8n de bout en bout (nécessite l'URL et le secret du webhook)
$env:NAKHLA_WEBHOOK_URL="https://<instance-n8n>/webhook/whatsapp-reply-ar"
$env:NAKHLA_WEBHOOK_SECRET="<secret du credential X-Nakhla-Secret>"
node scripts/wa-test-battery.mjs webhook
```

Chaque exécution écrit un rapport UTF-8 dans `logs/wa-test-battery-<horodatage>.md`
(le terminal Windows casse l'affichage de l'arabe, pas le fichier).

Les secrets sont lus dans l'environnement, puis dans `.env.local` en repli. Le
script n'affiche jamais leur valeur.

---

## 3. Phase A — Canal WhatsApp (`env`, `send`, `limits`)

| # | Cas | Attendu | Pourquoi |
|---|---|---|---|
| A1 | Token valide | `200` + `id` | Un token expiré produit des `401` opaques dans n8n |
| A2 | Accès au numéro émetteur | `200` + `display_phone_number` | Vérifie que le token couvre bien le `phone_number_id` |
| A3 | Template `hello_world` | `200` + `wamid` | Seul envoi garanti hors fenêtre 24 h |
| A4 | Texte libre (1 langue) | `200` + `wamid` | Format utilisé par les fiches |
| A5 | Texte libre (9 langues) | 8 `wamid` (ar exclu) | Vérifie RTL, accents, scripts non latins |
| A6 | Texte de 5000 caractères | `4xx` | Au-delà de 4096, Meta doit refuser, pas tronquer |
| A7 | Destinataire non autorisé | `4xx` | Vérifie que l'allow-list du numéro de test bloque |
| A8 | Mauvais `phone_number_id` | `4xx` | Vérifie que le token n'ouvre pas tous les numéros |
| A9 | Texte vers un destinataire n'ayant jamais écrit | `200` + `wamid` mais **aucune livraison** | Comportement Meta : rejet silencieux hors fenêtre 24 h |
| A10 | Même texte après un message du destinataire | livraison réelle | Valide la fenêtre 24 h et le canal texte |

**Point d'attention A4/A5** — un `200` + `wamid` ne prouve pas la livraison :
Meta accepte le message puis peut le rejeter en asynchrone. La validation réelle
est la réception sur le téléphone, ou l'abonnement webhook aux statuts
(`delivered` / `failed`).

**Résultat confirmé le 10/12/2026** — un texte libre accepté (`wamid` renvoyé,
HTTP 200) n'est **pas** délivré à un destinataire qui n'a jamais écrit au numéro
émetteur. Preuve : deux envois texte consécutifs vers `+966 58 227 5037` restés
invisibles ; le même envoi vers `+216 25 924 530` reçu ; puis, après que le `+966`
a envoyé un message au numéro de test, le renvoi texte est **arrivé immédiatement**
(`wamid…QTIyQjY0OUFDM0I4MDlCOEUzAA==`).

Conclusion : Meta accepte le message puis le supprime silencieusement quand la
fenêtre de 24 h est fermée. Aucun code d'erreur n'est renvoyé — seul un webhook
de statut `failed` permettrait de le détecter en production.

**Conséquence métier** : le premier message à un nouveau client **doit** être un
template approuvé. Le workflow sortant actuel n'envoie que `type: 'text'` : tout
premier contact échouera sans trace visible côté conseiller.

---

## 4. Phase B — Traduction (`translate`)

Corpus arabe volontairement chargé en chiffres, poids, montants et nom d'hôtel :

1. `السلام عليكم، عندنا تمر سكري 1 كغ بـ 45 ريال.`
2. `التوصيل إلى فندق دار التقوى في المدينة مجاني للطلبات فوق 300 ريال.`
3. `متوفر: علبة 500 غ، علبة 1 كغ، كرتون 3 كغ، كرتون 7 كغ، وكرتون 20 كغ.`

Matrice : 3 phrases × 8 langues cibles = **24 cas**. Pour chacun :

- la traduction existe et n'est pas vide ;
- les chiffres/poids de la phrase source sont toujours présents après traduction
  (les chiffres arabo-indiens sont normalisés avant comparaison).

### Ce que la batterie ne peut pas garantir

Le nœud `Construire prompt AR → langue client` fabrique un prompt qui **n'est
jamais envoyé** : le nœud Google Translate n'envoie que `q`, `source`, `target`.
Les règles « préserver poids, SAR, noms d'hôtels » ne sont donc pas appliquées
par le moteur. La batterie vérifie les chiffres, pas la formulation commerciale.

Conséquence : `ريال` peut devenir *riyals*, *রিয়াল*, *里亚尔*… selon la langue.
Si la devise doit rester `SAR`, il faut soit un glossaire Google, soit un vrai
moteur LLM qui consomme le prompt déjà présent.

### Défauts de détection de langue (workflow entrant)

| Cas | Comportement constaté | Impact |
|---|---|---|
| Ourdou (`ur`) | détecté `ar` (même alphabet) | Le client reçoit une réponse en arabe |
| Malais (`ms`) | jamais détecté, retombe sur `en` | Réponse en anglais |
| Chinois (`zh-CN`) | jamais détecté, retombe sur `en` | Réponse en anglais |
| Langue inconnue | défaut `en` côté entrant, `ar` côté sortant | Incohérence entre les deux workflows |

`ur` et `ms` ne peuvent être atteints que par la mémoire (Data table
`nakhla_langues`), donc par un premier message explicite ou une saisie admin.

---

## 5. Phase C — Workflow n8n sortant (`webhook`)

| # | Cas | Attendu |
|---|---|---|
| C1 | Payload nominal | `200` (réponse du nœud `Répondre 200`) |
| C2 | Secret absent | `401`/`403` |
| C3 | `wa_number` manquant | `5xx` + message explicite |
| C4 | `advisor_text_ar` manquant | `5xx` + message explicite |
| C5 | Numéro envoyé avec `+` | `200` (le nœud de validation nettoie) |

Chaîne couverte : webhook → validation → lecture Data table → IF `ar`/non-`ar`
→ Google Translate → normalisation → envoi WhatsApp → réponse HTTP.

Cas à ajouter manuellement (non automatisables sans données de test) :

| # | Cas | Comment |
|---|---|---|
| C6 | Client `ar` | Payload sans langue mémorisée : le `IF` doit sauter Google |
| C7 | Langue mémorisée `fr` | Insérer une ligne `nakhla_langues` pour le numéro, puis payload |
| C8 | Google Translate en échec | Clé invalide → le workflow doit répondre `502`, jamais envoyer de l'arabe |

---

## 6. Phase D — Workflow n8n entrant (`GDOiIq4ME3ehGXrW`)

À valider manuellement depuis le webhook Meta (ou la console *Configuration de
l'API* → *Envoyer un message*) :

| # | Cas | Attendu |
|---|---|---|
| D1 | Vérification Meta (`hub.challenge`) | challenge renvoyé, `200` |
| D2 | Token de vérification invalide | `403` |
| D3 | Message texte | langue détectée, ligne écrite dans `nakhla_langues` |
| D4 | Statut `delivered`/`read` | ignoré (`skip=true`), aucune réponse |
| D5 | Message média | `[media: image]` + légende |
| D6 | Message vocale | `[media: audio]` |
| D7 | Deux messages du même client | la langue mémorisée est réutilisée |
| D8 | Panne Make | l'erreur ne doit pas perdre la langue mémorisée |

---

## 7. Défauts connus à corriger avant la production

| # | Défaut | Où | Sévérité |
|---|---|---|---|
| 1 | Token WhatsApp en clair dans le JSON du workflow | n8n, `Authorization` | Critique |
| 2 | Clé Google Translate en clair dans l'URL du nœud | n8n, `?key=` | Critique |
| 3 | Prompt métier construit mais jamais utilisé | `Construire prompt AR → langue client` | Fonctionnel |
| 4 | `ur` / `ms` / `zh-CN` inatteignables par détection | `Langue client (mémoire + détection)` | Fonctionnel |
| 5 | Défaut `en` (entrant) vs `ar` (sortant) | les deux workflows | Cohérence |
| 6 | Aucune gestion d'erreur (`onError`) | tous les nœuds HTTP | Robustesse |
| 7 | `wa_number` non validé au-delà des chiffres | validation payload | Robustesse |
| 8 | Aucun contrôle de longueur avant envoi | nœud WhatsApp | Robustesse |
| 9 | Premier contact impossible : envoi `type: 'text'` uniquement, aucun repli template | nœud WhatsApp | Critique |

---

## 8. Résultats

Le rapport détaillé est écrit dans `logs/wa-test-battery-<horodatage>.md`.
Consigner ici la synthèse de chaque campagne :

| Date | Phase | OK / Total | Commentaire |
|---|---|---|---|
| 2026-12-10 | `env` | 4/4 | Token 295 car., `+1 555-194-5383` `VERIFIED`/`GREEN` |
| 2026-12-10 | `translate` | 24/24 | 3 phrases × 8 langues ; valeurs numériques préservées partout |
| 2026-12-10 | `limits` | 3/3 | `4096` max, `#131030` allow-list, `#100` mauvais numéro |
| 2026-12-10 | `send` | 9/9 | Template + 8 langues vers `+966`, tous acceptés (A3, A5) |
| 2026-12-10 | `webhook` | — | Non exécuté : secret `X-Nakhla-Secret` non fourni |

### Constats de la campagne du 10/12/2026

1. **Livraison texte, `+966 58 227 5037`** : `wamid` renvoyé (HTTP 200) mais message
   absent du téléphone, deux fois. Le même envoi sur `+216 25 924 530` est arrivé.
   Le canal, le token et l'émetteur sont donc sains ; l'anomalie est liée au
   destinataire. Hypothèse retenue : fenêtre de 24 h fermée côté `+966`, rejet
   silencieux sur numéro de test.
2. **Numéraux bengalis** : Google Translate convertit `500` en `৫০০` pour `bn`.
   Les valeurs sont exactes (normalisation vérifiée), mais la règle « préserver
   les chiffres » n'est pas respectée littéralement.
3. **Devise** : `ريال` devient *riyals* / *riyal* / *里亚尔* / *রিয়াল* selon la
   langue, jamais `SAR`. Le prompt métier qui interdirait cette conversion n'est
   pas envoyé au moteur (§ 4).
4. **Refus explicites** : Meta renvoie bien `400` avec un message clair pour le
   dépassement de 4096 caractères et l'allow-list. Aucun risque de troncature
   silencieuse côté API — mais le workflow n8n ne vérifie pas la longueur avant
   d'appeler, donc l'erreur brute partira au conseiller.
