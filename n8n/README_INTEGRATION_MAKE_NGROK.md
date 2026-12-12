# Intégration Make.com ↔ n8n local (tunnel ngrok) — Nakhla Al Mubarakah (WhatsApp)

Ce guide complète les workflows n8n exportés dans ce dossier pour la traduction bidirectionnelle WhatsApp (arabe métier) avec repli automatique via **Make.com** (Error Handler) si le poste local n8n/ngrok est indisponible.

## Contexte (à vérifier avant tout changement)

- **n8n** : instance **locale** (npm/Node sur Windows), port **5678**, **sans** conteneur Docker n8n sur cette machine.
- **ngrok** : agent actif, tunnel public **fixe** (dev domain) :
  - **URL publique** : `https://preseason-cognition-babied.ngrok-free.dev`
  - **Upstream** : `http://localhost:5678`
- **Variables d’environnement utilisateur Windows** (à garder cohérentes) :
  - `WEBHOOK_URL` = `https://preseason-cognition-babied.ngrok-free.dev`
  - `N8N_WEBHOOK_URL` = `https://preseason-cognition-babied.ngrok-free.dev`
  - `N8N_EDITOR_BASE_URL` = `https://preseason-cognition-babied.ngrok-free.dev`
  - `N8N_PROXY_HOPS=1`, `N8N_SECURE_COOKIE=false` (selon ton démarrage local)

> En cas de changement de domaine ngrok, mets à jour ces variables **et** les URLs ci‑dessous dans Make **et** relance n8n.

## Fichiers fournis

| Fichier | Rôle |
|--------|------|
| `Nakhla_WA_Entrant_Traduction_AR.json` | Webhook entrant WhatsApp → détection/stockage langue client → traduction vers **ar** → transmission au conseiller (sortie à câbler : Make/WA/Slack…) |
| `Nakhla_WA_Sortant_Traduction_Client.json` | Réception d’une réponse **arabe** du conseiller → lookup langue client → traduction → envoi via **WhatsApp Cloud API** |

## URLs exactes (à utiliser tels quels sauf changement de domaine)

| Endpoint n8n (production) | URL complète |
|---------------------------|----------------|
| Entrant (point d’entrée recommandé depuis Make ou passerelle) | `https://preseason-cognition-babied.ngrok-free.dev/webhook/whatsapp-nakhla` |
| Sortant (Make envoie la réponse arabe du conseiller) | `https://preseason-cognition-babied.ngrok-free.dev/webhook/whatsapp-reply-ar` |

**Tests manuels rapides (PowerShell, après en-tête secret configuré — voir ci‑dessous) :**

```powershell
$secret = Get-Content "$env:USERPROFILE\.n8n\webhook-secret.txt" -Raw
Invoke-WebRequest -Uri "https://preseason-cognition-babied.ngrok-free.dev/webhook/whatsapp-nakhla" `
  -Method POST -ContentType "application/json" `
  -Headers @{ "X-Nakhla-Secret" = $secret } `
  -Body '{"test":true}' -UseBasicParsing
```

> Une réponse **404** depuis n8n signifie que le workflow n’est pas actif ou le chemin diffère ; une **401** signifie que le secret/tunnel bloque (normal sans bon en-tête). Un **200/2xx** dépend de ta logique finale.

## Raccordement dans Make.com

### Module principal (appel vers n8n quand le PC est actif)

1. **Module** : `HTTP` → **Make a request** (ou équivalent selon ton scénario).
2. **URL** : une des URLs ci‑dessus selon le flux.
3. **Method** : `POST`.
4. **Headers** (obligatoires) :
   - `Content-Type: application/json`
   - `X-Nakhla-Secret: <même valeur que dans n8n Header Auth et que la policy ngrok si tu la gardes alignée>`
5. **Body** : JSON (payload WhatsApp Cloud API pour l’entrant, ou payload interne pour le sortant — voir schémas plus bas).

### Schéma minimal recommandé (sortant : conseiller → client)

Corps JSON envoyé au webhook `whatsapp-reply-ar` (exemple) :

```json
{
  "wa_number": "9665XXXXXXXX",
  "advisor_text_ar": "مرحباً بك في نخلة المباركة…",
  "message_type": "text"
}
```

- `wa_number` : numéro au format attendu par WhatsApp Cloud API (sans `+`, ex. `9665…`) ou tel que tu le normalises dans le workflow.
- Le workflow doit retrouver la **langue mémorisée** du client pour ce numéro (voir section stockage) puis traduire `advisor_text_ar` vers cette langue (ou conserver l’arabe si langue = `ar`).

### Schéma entrant (WhatsApp → n8n → vous)

En général Meta envoie un webhook complexe. Tu peux :
- soit faire pointer **Meta WhatsApp Business** directement vers `…/webhook/whatsapp-nakhla` (si ton réseau/Meta le permet via HTTPS public) **en ajoutant la vérification d’en-tête** côté n8n (et en désactivant ou adaptant la policy ngrok si Meta n’ajoute pas ton header — alors utilise plutôt **Make comme relais** qui ajoute `X-Nakhla-Secret`) ;
- soit faire : **Meta → Make → (HTTP vers n8n avec secret) →** (selon ton architecture actuelle).  
Le README du projet doit refléter **ton** choix ; les workflows ci‑dessous supposent que l’appelant HTTP ajoute `X-Nakhla-Secret`.

### Error Handler (bascule automatique si n8n indisponible)

Objectif : si le module HTTP vers n8n échoue (timeout, 5xx, connexion refusée, PC éteint), **Make exécute le chemin de secours** (ex. file d’attente, notification, ou un autre traitement).

1. Sur le module HTTP (vers n8n), ajoute un **Error Handler** / route d’erreur.
2. Conditions typiques : erreur réseau, statut >= 500, ou timeout.
3. Action de secours (exemples) :
   - Créer un enregistrement dans **Google Sheets / Airtable / Data Store** « à retraiter » ;
   - Envoyer une alerte (email/Telegram/Slack) « n8n local down » ;
   - Ou appeler une **API de secours** (si tu en as une hébergée) — à documenter ici.
4. **Important** : ne pas boucler indéfiniment sans backoff ; journaliser `timestamp`, `payload` (ou référence), `error`.

## Étapes de test de bout en bout

### Test 1 — n8n actif via ngrok (chemin nominal)

1. Démarrer n8n et le tunnel (ex. `start-public.ps1` dans `C:\Users\BY 4\.n8n` ou commandes équivalentes) :  
   `ngrok http 5678 --url https://preseason-cognition-babied.ngrok-free.dev ...` (avec ta policy si utilisée).
2. Vérifier :
   - `GET https://preseason-cognition-babied.ngrok-free.dev/healthz` → **200**.
   - Dans n8n : workflows **activés** (Entrant et/ou Sortant selon le test).
3. Dans Make, lancer le scénario avec un **payload de test** minimal vers l’URL n8n + header `X-Nakhla-Secret`.
4. Vérifier dans n8n : **Executions** (succès), logs, et côté WhatsApp Cloud API si appel effectué (voir identifiants).

### Test 2 — arrêt de n8n pour vérifier la bascule automatique (Error Handler)

1. Noter l’heure, préparer un test Make (même payload que Test 1).
2. Arrêter n8n **et/ou** arrêter ngrok (simule PC off / tunnel down), par exemple :
   - fermer les processus n8n/ngrok, ou exécuter ton script d’arrêt si présent.
3. Déclencher le scénario Make : le module HTTP vers n8n doit **échouer**.
4. Vérifier que l’**Error Handler** s’exécute (entrée dans la file d’alerte/sheet, notification reçue, etc.).
5. Redémarrer n8n + ngrok, retraiter les éléments mis en file si applicable.

## Sécurité et bonnes pratiques

- **Ne jamais** commiter de secrets (`X-Nakhla-Secret`, tokens WhatsApp `Authorization: Bearer ...`, clés API traduction) dans Git. Utiliser **Credentials n8n** ou variables d’environnement injectées au runtime.
- Garder **deux couches** si possible : (1) policy ngrok bloquant `/webhook*` sans secret, (2) **Header Auth** dans le nœud Webhook n8n vérifiant `X-Nakhla-Secret`.
- Utiliser des chemins **non devinables** en plus du secret si tu exposes à Internet (ex. `whatsapp-nakhla-v2-<token>`) — optionnel.
- Limiter l’exposition de l’éditeur n8n : ne pas publier l’UI sans protection ; préférer l’accès local ou VPN/Cloudflare Access si ouvert.
- Journaliser les `from` et erreurs sans stocker de contenus sensibles plus que nécessaire (RGPD / bonnes pratiques).

## Points de vigilance quotas et fiabilité

- **ngrok (plan gratuit typique)** : 1 tunnel agent actif, limites de sessions/connexions selon offre ; un redémarrage peut changer certains comportements (le **dev domain** fixe évite le changement d’URL). Vérifie ton tableau de bord.
- **n8n local** : dépend de l’alimentation du PC, mises en veille, mises à jour Windows. Pour la prod, envisager hébergement (Docker/VPS) ultérieurement.
- **WhatsApp Cloud API** : respecter les limites de débit Meta, fenêtres de messagerie (fenêtre 24 h pour certains messages libres selon règles en vigueur), et templates si tu envoies hors session — à cadrer dans les workflows.
- **Traduction** : quotas/facturation des APIs (OpenAI, DeepL, Google, etc.) ; prévoir fallback ou message d’erreur maîtrisé vers le conseiller.

## Rappels métier (à intégrer dans prompts de traduction)

- Langues : `ar`, `fr`, `en`, `tr`, `bn`, `id`, `ur`. Détection/mémorisation par numéro WhatsApp (`from`).
- Entrant : client → langue détectée/mémorisée → traduction **vers l’arabe** en préservant chiffres, poids, noms d’hôtels, montants en **SAR**.
- Sortant : conseiller écrit en arabe → traduction vers langue mémorisée du client (si `ar`, pas de traduction).
- Règles commerciales/logistiques à faire respecter dans les instructions aux modèles : formats (vrac/poids, boîtes 500 g / 1 kg, cartons 3/7/20 kg ; **pas de coffrets bois/écrin**), remises dégressives (vrac/poids selon paliers indiqués ; emballés/cadeaux site prix fixe), livraison Médine gratuite > **200 SAR** (15 SAR sinon ; hors Médine dès 40 SAR), option dépôt réception/hôtel : demander de laisser le règlement (rappel montant exact en SAR) à la réception/concierge **au nom de « النّخلة المباركة للتّمور »** avec nom client/responsable, **retrait en boutique** : ne jamais mentionner l’obligation d’apporter le règlement pour lancer la préparation.
 

Cerise sur le gâteau : après import des JSON, renseigne dans n8n les **Credentials** (Header Auth `X-Nakhla-Secret`, token WhatsApp, clé traduction) et le **stockage** de la langue client avant de tester en réel.