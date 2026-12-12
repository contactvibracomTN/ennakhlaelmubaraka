════════════════════════════════════════════════════════════════════
RELANCE CONTEXTUELLE — SPEC (P1 : extraction d'état) + plan relance
Nakhla · 12/12/2026
════════════════════════════════════════════════════════════════════

À QUOI SERT CE DOCUMENT
--------------------------------------------------------------------
Ce document est la **spécification de référence** (source de vérité) pour :
  1. le développeur / l'opérateur qui branche la relance dans n8n ;
  2. le prompt Gemini d'extraction d'état (P1) — les états, conditions et
     règles ci-dessous sont ce que l'IA doit appliquer ;
  3. la validation métier (toi) : tu valides les états, les conditions,
     les textes et les garde-fous AVANT toute mise en œuvre.

Ce n'est PAS un texte envoyé aux clients. Les textes clients sont les
modèles/messages listés en section 6 (à valider séparément).

STATUT
  P1            : extraction d'état + table etat_client — ✅ FAIT (12/12,
                  workflow entrant GDOiIq4ME3ehGXrW, 32 nœuds, actif).
                  Chaîne : Lire état client (P1) → Préparer extraction état
                  (P1) → Gemini — extraire état (P1) → Normaliser état (P1)
                  → Enregistrer état client (P1). Plus « Horodater réponse
                  magasin (P1) » sur la branche conseiller.
                  Tests réels : nouveau client → prix_envoye/sukkari ;
                  message suivant → commande_confirmee + adresse (upsert,
                  aucun doublon).
  P2            : relances automatiques (planificateur) — À IMPLÉMENTER.
  P3            : mesure / ajustement — APRÈS P2.

════════════════════════════════════════════════════════════════════
1. RÈGLE D'OR — 100 % GRATUIT (contrainte non négociable)
════════════════════════════════════════════════════════════════════
Aucun process payant. Tout repose sur la fenêtre de service Meta :

  • Le CLIENT envoie un message → une fenêtre de 24 h s'ouvre.
  • Pendant ces 24 h : les messages TEXTE LIBRE (non-template) sont
    GRATUITS. (L'envoi du magasin ne rouvre/prolonge PAS la fenêtre.)
  • Après 24 h (fenêtre fermée) : seul un MODÈLE approuvé peut être
    envoyé — et les modèles sont FACTURÉS (marketing = payant même dans
    la fenêtre ; utility = payant hors fenêtre). => INTERDIT ici.

Conséquence de conception (gratuite) :
  - Les relances sont envoyées en TEXTE LIBRE, DANS la fenêtre de 24 h,
    avant sa fermeture (marge de sécurité : 23 h 30 après le dernier
    message du CLIENT).
  - On ne peut PAS relancer après fermeture de fenêtre sans payer.
  - La « 2e relance » décrite plus bas est donc elle aussi envoyée AVANT
    la fermeture de la même fenêtre (ex. relance 1 à T+23h10, relance 2 à
    T+23h45, T = dernier message client) — toujours gratuit.
  - Si le client ne répond pas avant la fermeture (24 h) : aucun autre
    message n'est possible gratuitement => le prospect est classé PERDU
    et la conversation est close (aucune relance payante).
  - Aucun template marketing/utilitaire n'est utilisé pour relancer ;
    `nakhla_commande_prete` reste réservé au cas asynchrone 131047 déjà
    en place (et ne sera pas déclenché par ce mécanisme).

════════════════════════════════════════════════════════════════════
2. WORKFLOW CIBLE (bout en bout)
════════════════════════════════════════════════════════════════════
Référence : ta description.

  Client demande prix/produit
        │
        ▼
  IA répond (prix + quantités PRÉCIS, depuis docs/liste-prix-officielle.md)
        │  + P1 enregistre l'état = prix_envoye (variété, quantité)
        ▼
  Client disparaît
        │
        ├─ T+23h10 (fenêtre ouverte) → RELANCE 1 (texte libre, gratuit)
        │       « prix demandés + prix envoyés, silence »
        │       │
        │       ├─ client répond → IA reprend la discussion (texte libre)
        │       │                  P1 met à jour l'état selon la réponse
        │       │
        │       └─ pas de réponse
        │               │
        │               ├─ T+23h45 (fenêtre encore ouverte) → RELANCE 2
        │               │     (texte libre, gratuit) — dernier rappel
        │               │       │
        │               │       ├─ client répond → IA reprend
        │               │       └─ pas de réponse jusqu'à 24 h
        │               │               → fenêtre fermée
        │               │               → état = PERDU, conversation close
        │               │               → PLUS AUCUNE RELANCE
        │
        └─ (si le client répond avant T+23h10 : pas de relance,
            l'IA continue normalement)

Note : les deux relances se font dans la MÊME fenêtre de 24 h (gratuite).
Aucune relance n'est envoyée après fermeture de fenêtre.

════════════════════════════════════════════════════════════════════
3. ÉTATS DU PROSPECT — à valider (ce que Gemini doit renvoyer)
════════════════════════════════════════════════════════════════════
Gemini analyse le DERNIER échange (message client + réponse conseiller/IA
+ contexte récent) et renvoie UN seul état + les faits. Règles :
  - se baser sur des FAITS explicites du texte, pas d'inférence floue ;
  - en cas de doute entre deux états, choisir le moins avancé ;
  - ne jamais inventer un prix, une variété ou une confirmation.

| État (etape) | CONDITIONS REQUISES (toutes vraies) | Ce que ce N'EST PAS |
|---|---|---|
| `nouveau` | Premier contact OU intention non claire ; aucune demande de prix précise identifiée. | Pas de variété/prix identifié. |
| `prix_demande` | Le client a demandé le prix / la disponibilité d'une variété ou d'un produit identifiable, MAIS le prix/quantité n'a PAS encore été fourni dans l'échange. | Le prix a déjà été envoyé → `prix_envoye`. |
| `prix_envoye` | (a) Une variété/produit identifiable est connue ET (b) le prix (et/ou les quantités) a été fourni au client (par l'IA ou le conseiller) ET (c) le client n'a PAS formulé de commande claire confirmée. C'est l'état "prospect intéressé, a reçu l'info, n'a pas conclu". | Pas de commande claire confirmée ; pas d'adresse/paiement en cours. |
| `commande_formulee` | Le client a formulé une commande claire (variété + quantité/poids précis) MAIS (a) il n'a pas confirmé explicitement, OU (b) la confirmation a été demandée ("Confirmez-vous votre commande ?") et le client n'a pas répondu oui. | Une simple question de prix n'est PAS une commande. |
| `commande_confirmee_attente_adresse` | (a) Commande claire (variété + quantité/poids) ET (b) le client a confirmé explicitement (réponse affirmative claire à la demande de confirmation) ET (c) l'adresse de livraison est manquante ou incomplète (ou le mode de livraison n'est pas tranché). | Si l'adresse est déjà fournie et complète → `commande_confirmee`. |
| `commande_confirmee` | Commande claire + confirmation explicite du client + adresse/mode de livraison fourni. Prête pour traitement humain (paiement/livraison = humain). | Ne déclenche PAS de relance automatique. |
| `cloture` | Conversation terminée (commande livrée/annulée, ou le conseiller a clos). | — |
| `perdu` | (a) Le prospect n'a pas répondu à la relance 2 avant fermeture de fenêtre, OU (b) le client a refusé clairement ("non merci", "pas intéressé"). | Un silence APRÈS relance 1 seulement n'est pas encore "perdu" (relance 2 possible). |
| `optout` | Le client demande explicitement l'arrêt des messages ("stop", "arrêtez", "ne m'écrivez plus"). | Prioritaire sur tout autre état. |

RÈGLES DE DÉTECTION (pour le prompt Gemini)
  - "Confirmation explicite" = le client répond oui/ok/confirme/d'accord de
    façon non ambiguë à une question de confirmation. Une question ou un
    silence n'est PAS une confirmation.
  - "Commande claire" = au moins (variété/produit) + (quantité ou poids).
    Une demande de prix seule n'est pas une commande.
  - "Prix envoyé" = un message du magasin contient un prix/chiffre de prix
    pour la variété demandée (issu de la liste officielle).
  - Si le client relance un nouveau sujet, mettre à jour l'état sur le
    sujet le plus récent.
  - OPT-OUT et refus clair priment toujours.

════════════════════════════════════════════════════════════════════
4. SCHÉMA JSON GEMINI (P1) — à valider avant branchement
════════════════════════════════════════════════════════════════════
Sortie STRICTE (JSON uniquement, aucun texte autour) :

{
  "etape": "nouveau|prix_demande|prix_envoye|commande_formulee|commande_confirmee_attente_adresse|commande_confirmee|cloture|perdu|optout",
  "variete": "string ou null",
  "quantite": "string ou null",
  "adresse": "string ou null",
  "prix_devis_envoye": true,
  "commande_confirmee_client": true,
  "resume": "1 phrase factuelle courte (<= 160 caractères)",
  "confiance": "haute|moyenne|faible"
}

Exemples (attendus) :

- Client: "سعر السكري المفتل؟" / magasin a répondu le prix →
  {"etape":"prix_envoye","variete":"سكري مفتل","quantite":null,"adresse":null,
   "prix_devis_envoye":true,"commande_confirmee_client":false,
   "resume":"Client a demandé le prix du sukkari, prix envoyé.","confiance":"haute"}

- Client: "أبي 3 كيلو سكري مفتل فاخر، العنوان ..."، puis "نعم أكد الطلب" →
  {"etape":"commande_confirmee","variete":"سكري مفتل فاخر","quantite":"3 kg",
   "adresse":"(adresse donnée)","prix_devis_envoye":true,
   "commande_confirmee_client":true,
   "resume":"Commande 3 kg sukkari premium confirmée, adresse fournie.","confiance":"haute"}

- Client confirme mais sans adresse →
  etape = "commande_confirmee_attente_adresse", adresse = null.

PROMPT SYSTÈME (proposé pour le nœud Gemini P1) :
  "Tu es un extracteur d'état commercial pour la boutique نخلتي (dattes,
   Médine). Tu reçois l'historique récent et le dernier message.
   Tu renvoies UNIQUEMENT un JSON valide (sans markdown) conforme au schéma.
   Règles: faits explicites seulement; pas d'invention de prix/variété;
   en cas de doute etape = l'état le moins avancé; optout/refus clair
   prioritaire; confirmation = oui explicite à une question de confirmation;
   commande claire = variété/produit + quantité/poids; prix_devis_envoye=true
   seulement si un prix a réellement été communiqué."

ENTRÉE utilisateur (construite par le nœud Code) :
  - langue_client, variete/prix connus du contexte si présents,
  - historique récent (ai_hist existant, 4-6 derniers messages),
  - dernier message client (texte_original + texte traduit),
  - dernière réponse magasin (si disponible).

════════════════════════════════════════════════════════════════════
5. STOCKAGE P1 — table `etat_client` (n8n Data Table, gratuit/local)
════════════════════════════════════════════════════════════════════
Une ligne par client (clé = wa_id). Mise à jour à chaque message entrant.

Champs proposés :
  wa_id (string, clé)
  langue (string)
  profile_name (string)
  etape (string)
  variete (string)
  quantite (string)
  adresse (string)
  prix_devis_envoye (boolean)
  commande_confirmee_client (boolean)
  resume (string)
  confiance (string)
  dernier_msg_client_at (ISO datetime)   ← sert au calcul T+23h10/23h45
  dernier_msg_magasin_at (ISO datetime)
  relance_1_at (ISO datetime, null)
  relance_2_at (ISO datetime, null)
  relance_count (number, défaut 0)
  statut_relance (actif|perdu|cloture|optout)

Note : P1 crée la table et l'alimente. Le planificateur (P2) ne fait que
la lire/mettre à jour — pas d'autre stockage.

════════════════════════════════════════════════════════════════════
6. RELANCES (P2) — textes & séquence (GRATUIT, texte libre)
════════════════════════════════════════════════════════════════════
Canal : message TEXTE LIBRE WhatsApp (gratuit, fenêtre 24 h ouverte).
Pas de template. Personnalisation = valeurs extraites (variete/prenom)
injectées dans le texte par le nœud Code (l'IA choisit le scénario et
les valeurs; le texte de base reste maîtrisé).

Séquence pour l'état `prix_envoye` (cas principal) :

  RELANCE 1 — à T + 23 h 10 (fenêtre ouverte)
  condition : etape=prix_envoye ET dernier_msg_client_at <= now-23h10
              ET relance_count=0 ET statut_relance=actif
  texte (ar) :
    « مرحباً {{1}}، طلبتم أسعار {{2}}. هل ما زلتم ترغبون في معرفة المزيد
      أو إتمام الطلب؟ فريقنا في خدمتكم. »
  (fr) : « Bonjour {{1}}, vous nous avez demandé les prix de {{2}}.
          Souhaitez-vous toujours en savoir plus ou passer commande ?
          Notre équipe reste à votre disposition. »

  RELANCE 2 — à T + 23 h 45 (fenêtre encore ouverte) — UNIQUEMENT si
              aucune réponse du client après relance 1
  condition : etape=prix_envoye ET relance_1_at non nul ET pas de
              réponse client après relance_1_at ET now <= T+23h50
              ET relance_count=1 ET statut_relance=actif
  texte (ar) :
    « مرحباً {{1}}، عرض السعر الخاص بـ{{2}} لا يزال متاحاً. هل ترغبون في
      تأكيده أو تعديله؟ راسلونا وسنساعدكم. »
  (fr) : « Bonjour {{1}}, votre devis pour {{2}} est toujours disponible.
          Souhaitez-vous le confirmer ou l'ajuster ? Répondez à ce
          message, notre équipe vous accompagne. »

  SI PAS DE RÉPONSE après relance 2 jusqu'à fermeture (24 h) :
    → etape/statut_relance = perdu, conversation close, PLUS DE RELANCE.

  SI LE CLIENT RÉPOND (à relance 1 ou 2) :
    → l'IA reprend en texte libre ; P1 recalcule l'état ; relances
      remises à zéro pour le nouveau cycle (si nouvel état relançable).

Séquence pour `commande_confirmee_attente_adresse` :
  RELANCE 1 (T+23h10, texte libre) — ar :
    « مرحباً {{1}}، ينقصنا عنوانكم لتوصيل {{2}}. أرسلوا لنا العنوان لإتمام
      التوصيل. »
  (fr) : « Bonjour {{1}}, il nous manque votre adresse pour livrer {{2}}.
          Répondez avec votre adresse pour finaliser la livraison. »
  Pas de relance 2 agressive sur l'adresse : 1 seul rappel puis attente
  (le conseiller prend la main si besoin). Si pas de réponse → reste en
  attente (pas "perdu" automatique : la commande est confirmée).

Cas NON relancés automatiquement :
  - `commande_confirmee` (déjà en main humaine pour paiement/livraison)
  - `nouveau` / `prix_demande` sans prix envoyé (l'IA doit d'abord répondre)
  - `optout`, `cloture`, `perdu`

════════════════════════════════════════════════════════════════════
7. GARDE-FOUS
════════════════════════════════════════════════════════════════════
  • 100 % gratuit : texte libre uniquement, envoyé uniquement quand la
    fenêtre 24 h est ouverte. Zéro template de relance.
  • Max 2 messages de relance par cycle de fenêtre, puis PERDU (prix_envoye)
    ou attente humaine (adresse manquante).
  • Pas de relance si le client a répondu après le dernier message magasin.
  • Pas de relance sur optout / refus clair / clôture / commande confirmée.
  • Plage horaire d'envoi : 09:00–21:00 heure de Médine (Asia/Riyadh) ;
    si l'échéance tombe hors plage, envoyer à 09:00 le jour même (si la
    fenêtre est encore ouverte) sinon abandonner le cycle (gratuit > tout).
  • Un conseiller humain peut toujours reprendre (le conseiller est prioritaire).
  • Journalisation : chaque relance loggée (heure, scénario, wa_id, résultat).

════════════════════════════════════════════════════════════════════
8. CE QUE P1 IMPLÉMENTE MAINTENANT (après ta validation)
════════════════════════════════════════════════════════════════════
  1. Ajouter dans le workflow entrant GDOiIq4ME3ehGXrW un nœud Code
     « Préparer extraction état » + un nœud HTTP Gemini « Extraire état
     conversation » (même credential/clé Gemini, JSON strict, retryOnFail,
     onError continue) + un nœud Code « Enregistrer état client ».
  2. Créer une Data Table n8n `etat_client` (schéma section 5).
  3. Alimenter/mettre à jour la ligne à chaque message entrant (upsert
     par wa_id). Aucun message envoyé au client par P1.
  4. P1 ne touche PAS au flux conseiller/IA existant (branche en parallèle,
     non bloquante).

HORS P1 (plus tard, P2) : le planificateur de relance + l'envoi.
AUCUN coût : Gemini clé gratuite (déjà en place) + n8n local + Data Table
locale. Pas d'API Meta payante.
════════════════════════════════════════════════════════════════════
