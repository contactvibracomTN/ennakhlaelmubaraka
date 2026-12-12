#!/usr/bin/env node
/**
 * Batterie de tests WhatsApp / traduction — Nakhla.
 *
 * Couvre les trois couches du système :
 *   1. `env`       — token Meta, numéro émetteur, accès au numéro
 *   2. `translate` — matrice AR → 9 langues clientes via Google Translate
 *   3. `send`      — canal WhatsApp réel (template + texte libre, multi-langues)
 *   4. `limits`    — cas d'erreur du canal (message trop long, destinataire inconnu)
 *   5. `webhook`   — workflow n8n sortant de bout en bout (payloads valides/invalides)
 *
 * Les secrets sont lus dans l'environnement, avec repli sur `.env.local`.
 * Aucun secret n'est affiché : seules des longueurs ou des booléens le sont.
 *
 * Usage :
 *   node scripts/wa-test-battery.mjs env
 *   node scripts/wa-test-battery.mjs translate
 *   node scripts/wa-test-battery.mjs send --langs=fr,en --to=21625924530
 *   node scripts/wa-test-battery.mjs nine --to=21625924530,966582275037
 *   node scripts/wa-test-battery.mjs limits
 *   node scripts/wa-test-battery.mjs webhook
 *   node scripts/wa-test-battery.mjs all
 *
 * Variables attendues :
 *   WHATSAPP_TOKEN                (obligatoire pour env/send/limits)
 *   WHATSAPP_PHONE_NUMBER_ID      (défaut : 1566609479858411 — numéro de test)
 *   WHATSAPP_TEST_RECIPIENTS      (défaut : 21625924530 — liste séparée par virgules)
 *   GOOGLE_TRANSLATE_API_KEY      (obligatoire pour translate)
 *   NAKHLA_WEBHOOK_URL            (obligatoire pour webhook)
 *   NAKHLA_WEBHOOK_SECRET         (obligatoire pour webhook)
 *   NAKHLA_WEBHOOK_HEADER         (défaut : X-Nakhla-Secret)
 *
 * Sortie : un rapport Markdown UTF-8 dans `logs/wa-test-battery-<horodatage>.md`
 * plus un résumé ASCII sur la console (les consoles Windows cassent l'arabe).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

// ---------------------------------------------------------------------------
// Environnement
// ---------------------------------------------------------------------------

/** Charge `.env.local` sans écraser l'environnement réel. */
function loadEnvLocal() {
  const file = join(root, ".env.local");
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    const [, key, raw] = match;
    if (process.env[key] !== undefined) continue;
    process.env[key] = raw.trim().replace(/^["']|["']$/g, "");
  }
}

loadEnvLocal();

const GRAPH = "https://graph.facebook.com/v21.0";
const PHONE_ID = process.env.WHATSAPP_PHONE_NUMBER_ID || "1566609479858411";
const TOKEN = process.env.WHATSAPP_TOKEN || "";
const RECIPIENTS = (process.env.WHATSAPP_TEST_RECIPIENTS || "21625924530")
  .split(",")
  .map((value) => value.replace(/[^0-9]/g, ""))
  .filter(Boolean);
const GOOGLE_KEY = process.env.GOOGLE_TRANSLATE_API_KEY || "";

/** Les 9 langues clientes déclarées dans les deux workflows n8n. */
const LANGS = ["ar", "fr", "en", "ur", "tr", "bn", "id", "ms", "zh-CN"];
/** Langues réellement traduites (l'arabe est la source, pas une cible). */
const TARGETS = LANGS.filter((lang) => lang !== "ar");

/**
 * Corpus arabe de référence. Il contient volontairement des chiffres, des poids,
 * des montants et un nom d'hôtel : c'est ce que les règles métier demandent de
 * préserver, et c'est donc ce que la batterie vérifie.
 */
const CORPUS = [
  {
    id: "court",
    ar: "السلام عليكم، عندنا تمر سكري 1 كغ بـ 45 ريال.",
    keep: ["1", "45"],
  },
  {
    id: "livraison",
    ar: "التوصيل إلى فندق دار التقوى في المدينة مجاني للطلبات فوق 300 ريال.",
    keep: ["300"],
  },
  {
    id: "formats",
    ar: "متوفر: علبة 500 غ، علبة 1 كغ، كرتون 3 كغ، كرتون 7 كغ، وكرتون 20 كغ.",
    keep: ["500", "1", "3", "7", "20"],
  },
];

// ---------------------------------------------------------------------------
// Utilitaires
// ---------------------------------------------------------------------------

const rows = [];
let seq = 0;

/** Ajoute une ligne au rapport. */
function record(phase, name, expected, actual, ok) {
  rows.push({ id: `${phase}-${++seq}`, phase, name, expected, actual: String(actual), ok });
}

/**
 * Systèmes de numération que Google peut substituer à nos chiffres latins.
 * Une valeur reste correcte ; seul le glyphe change. On normalise donc vers
 * l'ASCII avant comparaison, et on signale la substitution dans le rapport.
 */
const NUMERAL_SYSTEMS = [
  { range: [0x0660, 0x0669], label: "arabo-indien" },
  { range: [0x06f0, 0x06f9], label: "persan" },
  { range: [0x09e6, 0x09ef], label: "bengali" },
  { range: [0x0966, 0x096f], label: "devanagari" },
];

/** Normalise tous les numéraux connus vers l'ASCII. */
function normalizeDigits(value) {
  let out = "";
  for (const char of String(value)) {
    const code = char.codePointAt(0);
    const system = NUMERAL_SYSTEMS.find(({ range }) => code >= range[0] && code <= range[1]);
    out += system ? String(code - system.range[0]) : char;
  }
  return out;
}

/** Détecte le système de numération utilisé dans une chaîne. */
function detectNumeralSystem(value) {
  const text = String(value);
  for (const { range, label } of NUMERAL_SYSTEMS) {
    for (let code = range[0]; code <= range[1]; code++) {
      if (text.includes(String.fromCharCode(code))) return label;
    }
  }
  return "latin";
}

/** Tronque pour le rapport sans casser l'UTF-8. */
function clip(value, max = 160) {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

async function graph(path, { method = "GET", body } = {}) {
  const response = await fetch(`${GRAPH}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const payload = await response.json().catch(() => ({}));
  return { status: response.status, payload };
}

async function googleTranslate(text, target) {
  const response = await fetch(
    `https://translation.googleapis.com/language/translate/v2?key=${encodeURIComponent(GOOGLE_KEY)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ q: text, source: "ar", target, format: "text" }),
    },
  );
  const payload = await response.json().catch(() => ({}));
  const raw = payload?.data?.translations?.[0]?.translatedText;
  if (raw) {
    return {
      ok: true,
      text: raw
        .replace(/&quot;/g, '"')
        .replace(/&#0?39;/g, "'")
        .replace(/&apos;/g, "'")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&amp;/g, "&"),
    };
  }
  return { ok: false, error: JSON.stringify(payload?.error || payload).slice(0, 240) };
}

// ---------------------------------------------------------------------------
// Phases
// ---------------------------------------------------------------------------

async function phaseEnv() {
  if (!TOKEN) {
    record("env", "token présent", "WHATSAPP_TOKEN défini", "absent", false);
    return;
  }
  record("env", "token présent", "WHATSAPP_TOKEN défini", `${TOKEN.length} caractères`, true);

  const me = await graph("/me?fields=id,name");
  record(
    "env",
    "token valide",
    "HTTP 200 + id",
    me.status === 200 ? `HTTP ${me.status}, id ${me.payload.id}` : `HTTP ${me.status} ${clip(JSON.stringify(me.payload))}`,
    me.status === 200 && Boolean(me.payload.id),
  );

  const phone = await graph(
    `/${PHONE_ID}?fields=display_phone_number,verified_name,quality_rating,code_verification_status,platform_type`,
  );
  const okPhone = phone.status === 200 && phone.payload?.display_phone_number;
  record(
    "env",
    "accès au numéro émetteur",
    "HTTP 200 + display_phone_number",
    okPhone
      ? `${phone.payload.display_phone_number} · ${phone.payload.verified_name} · ${phone.payload.code_verification_status} · ${phone.payload.quality_rating}`
      : `HTTP ${phone.status} ${clip(JSON.stringify(phone.payload))}`,
    okPhone,
  );

  record(
    "env",
    "destinataires configurés",
    "au moins 1 numéro autorisé",
    RECIPIENTS.join(", ") || "aucun",
    RECIPIENTS.length > 0,
  );
}

async function phaseTranslate() {
  if (!GOOGLE_KEY) {
    record("translate", "clé Google présente", "GOOGLE_TRANSLATE_API_KEY définie", "absente", false);
    return;
  }
  for (const sample of CORPUS) {
    for (const target of TARGETS) {
      const result = await googleTranslate(sample.ar, target);
      if (!result.ok) {
        record("translate", `${sample.id} → ${target}`, "traduction non vide", result.error, false);
        continue;
      }
      const flat = normalizeDigits(result.text);
      const missing = sample.keep.filter((token) => !flat.includes(token));
      const numerals = detectNumeralSystem(result.text);
      record(
        "translate",
        `${sample.id} → ${target}`,
        `non vide + valeurs ${sample.keep.join("/")} préservées`,
        `${clip(result.text, 110)}${numerals === "latin" ? "" : ` | chiffres ${numerals}`}${missing.length ? ` | MANQUANTS: ${missing.join(",")}` : ""}`,
        result.text.trim().length > 0 && missing.length === 0,
      );
    }
  }
}

async function phaseSend(options) {
  if (!TOKEN) {
    record("send", "token présent", "WHATSAPP_TOKEN défini", "absent", false);
    return;
  }
  const requested = options.langs && options.langs !== "all" ? options.langs.split(",") : options.langs === "all" ? TARGETS : ["fr"];
  const recipients = options.to ? [options.to] : RECIPIENTS;

  for (const to of recipients) {
    const template = await graph(`/${PHONE_ID}/messages`, {
      method: "POST",
      body: { messaging_product: "whatsapp", to, type: "template", template: { name: "salam", language: { code: "ar" } } },
    });
    record(
      "send",
      `template → ${to}`,
      "HTTP 200 + wamid",
      template.status === 200 ? clip(template.payload.messages?.[0]?.id) : `HTTP ${template.status} ${clip(JSON.stringify(template.payload))}`,
      template.status === 200 && Boolean(template.payload.messages?.[0]?.id),
    );

    for (const lang of requested) {
      // On réutilise la première phrase du corpus : c'est déjà du texte client réaliste.
      const result = lang === "ar" ? { ok: true, text: CORPUS[0].ar } : await googleTranslate(CORPUS[0].ar, lang);
      if (!result.ok) {
        record("send", `texte ${lang} → ${to}`, "traduction disponible", result.error, false);
        continue;
      }
      const sent = await graph(`/${PHONE_ID}/messages`, {
        method: "POST",
        body: {
          messaging_product: "whatsapp",
          to,
          type: "text",
          text: { body: `[${lang}] ${result.text}` },
        },
      });
      record(
        "send",
        `texte ${lang} → ${to}`,
        "HTTP 200 + wamid",
        sent.status === 200 ? clip(sent.payload.messages?.[0]?.id) : `HTTP ${sent.status} ${clip(JSON.stringify(sent.payload))}`,
        sent.status === 200 && Boolean(sent.payload.messages?.[0]?.id),
      );
    }
  }
}

/**
 * Campagne « 9 langues validées » : envoie le message de validation dans chaque
 * langue approuvée au conseiller et au client (rendu réel sur téléphone).
 */
async function phaseNine(options) {
  if (!TOKEN) {
    record("nine", "token présent", "WHATSAPP_TOKEN défini", "absent", false);
    return;
  }
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const textAr = "السّلام عليكم، تمّ إنجاز المهمّة بنجاح! نظام الترجمة الفوريّة يعمل بكفاءة";
  const langs = ["ar", "fr", "en", "tr", "ur", "bn", "id", "ms", "zh-CN"];
  const recipients = options.to
    ? options.to.split(",").map((value) => value.replace(/[^0-9]/g, "")).filter(Boolean)
    : ["21625924530", "966582275037"];

  for (const to of recipients) {
    for (const lang of langs) {
      let text = textAr;
      if (lang !== "ar") {
        const translated = await googleTranslate(textAr, lang);
        if (!translated.ok) {
          record("nine", `${lang} → ${to}`, "traduction disponible", translated.error, false);
          continue;
        }
        text = translated.text;
      }
      const sent = await graph(`/${PHONE_ID}/messages`, {
        method: "POST",
        body: { messaging_product: "whatsapp", to, type: "text", text: { body: text } },
      });
      const wamid = sent.payload?.messages?.[0]?.id;
      record(
        "nine",
        `${lang} → ${to}`,
        "HTTP 200 + wamid",
        sent.status === 200 && wamid ? `${clip(wamid, 40)} | ${clip(text, 70)}` : `HTTP ${sent.status} ${clip(JSON.stringify(sent.payload))}`,
        sent.status === 200 && Boolean(wamid),
      );
      await sleep(350);
    }
  }
}

async function phaseLimits(options) {
  if (!TOKEN) {
    record("limits", "token présent", "WHATSAPP_TOKEN défini", "absent", false);
    return;
  }
  const to = options.to || RECIPIENTS[0];

  // 1. Corps au-delà de la limite WhatsApp (4096 caractères).
  const tooLong = await graph(`/${PHONE_ID}/messages`, {
    method: "POST",
    body: { messaging_product: "whatsapp", to, type: "text", text: { body: "x".repeat(5000) } },
  });
  record(
    "limits",
    "texte de 5000 caractères",
    "refus explicite (HTTP 4xx + code d'erreur)",
    `HTTP ${tooLong.status} ${clip(JSON.stringify(tooLong.payload.error?.message || tooLong.payload))}`,
    tooLong.status >= 400,
  );

  // 2. Destinataire qui n'est ni réel ni autorisé.
  const unknown = await graph(`/${PHONE_ID}/messages`, {
    method: "POST",
    body: { messaging_product: "whatsapp", to: "999999999999", type: "text", text: { body: "probe" } },
  });
  record(
    "limits",
    "destinataire non autorisé",
    "refus explicite (HTTP 4xx)",
    `HTTP ${unknown.status} ${clip(JSON.stringify(unknown.payload.error?.message || unknown.payload))}`,
    unknown.status >= 400,
  );

  // 3. Numéro émetteur inexistant : le token ne doit pas donner accès à tout.
  const wrongPhone = await graph("/999999999999999/messages", {
    method: "POST",
    body: { messaging_product: "whatsapp", to, type: "text", text: { body: "probe" } },
  });
  record(
    "limits",
    "mauvais phone_number_id",
    "refus explicite (HTTP 4xx)",
    `HTTP ${wrongPhone.status} ${clip(JSON.stringify(wrongPhone.payload.error?.message || wrongPhone.payload))}`,
    wrongPhone.status >= 400,
  );
}

async function phaseWebhook() {
  const url = process.env.NAKHLA_WEBHOOK_URL || "";
  const secret = process.env.NAKHLA_WEBHOOK_SECRET || "";
  const header = process.env.NAKHLA_WEBHOOK_HEADER || "X-Nakhla-Secret";
  if (!url || !secret) {
    record("webhook", "configuration", "NAKHLA_WEBHOOK_URL + NAKHLA_WEBHOOK_SECRET", "incomplète", false);
    return;
  }

  const call = async (body, withSecret = true) => {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(withSecret ? { [header]: secret } : {}),
      },
      body: JSON.stringify(body),
    });
    const text = await response.text().catch(() => "");
    return { status: response.status, text };
  };

  const nominal = await call({ wa_number: RECIPIENTS[0], advisor_text_ar: CORPUS[0].ar, client_profile_name: "Batterie" });
  record("webhook", "payload nominal", "HTTP 200", `HTTP ${nominal.status} ${clip(nominal.text, 80)}`, nominal.status === 200);

  const noSecret = await call({ wa_number: RECIPIENTS[0], advisor_text_ar: CORPUS[0].ar }, false);
  record("webhook", "secret absent", "HTTP 401/403", `HTTP ${noSecret.status}`, [401, 403].includes(noSecret.status));

  const noNumber = await call({ advisor_text_ar: CORPUS[0].ar });
  record("webhook", "wa_number manquant", "HTTP 5xx + message d'erreur", `HTTP ${noNumber.status} ${clip(noNumber.text, 80)}`, noNumber.status >= 500);

  const noText = await call({ wa_number: RECIPIENTS[0] });
  record("webhook", "texte manquant", "HTTP 5xx + message d'erreur", `HTTP ${noText.status} ${clip(noText.text, 80)}`, noText.status >= 500);

  const plusFormat = await call({ wa_number: `+${RECIPIENTS[0]}`, advisor_text_ar: CORPUS[0].ar });
  record("webhook", "numéro avec +", "HTTP 200 (nettoyage du +)", `HTTP ${plusFormat.status}`, plusFormat.status === 200);
}

// ---------------------------------------------------------------------------
// Rapport
// ---------------------------------------------------------------------------

function writeReport() {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const dir = join(root, "logs");
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `wa-test-battery-${stamp}.md`);

  const byPhase = new Map();
  for (const row of rows) {
    if (!byPhase.has(row.phase)) byPhase.set(row.phase, []);
    byPhase.get(row.phase).push(row);
  }

  const lines = [
    `# Batterie de tests WhatsApp — ${new Date().toISOString()}`,
    "",
    `- Numéro émetteur : \`${PHONE_ID}\``,
    `- Destinataires : ${RECIPIENTS.map((r) => `\`+${r}\``).join(", ")}`,
    `- Langues cibles : ${TARGETS.join(", ")}`,
    "",
    "## Synthèse",
    "",
    "| Phase | Cas | OK | KO |",
    "|---|---|---|---|",
    ...[...byPhase.entries()].map(([phase, list]) => {
      const ok = list.filter((r) => r.ok).length;
      return `| ${phase} | ${list.length} | ${ok} | ${list.length - ok} |`;
    }),
    "",
    "## Détail",
    "",
    "| # | Phase | Cas | Attendu | Obtenu | Statut |",
    "|---|---|---|---|---|---|",
    ...rows.map(
      (row) =>
        `| ${row.id} | ${row.phase} | ${row.name} | ${row.expected} | ${row.actual.replace(/\|/g, "\\|")} | ${row.ok ? "✅" : "❌"} |`,
    ),
    "",
  ];

  writeFileSync(file, lines.join("\n"), "utf8");
  return file;
}

// ---------------------------------------------------------------------------
// Point d'entrée
// ---------------------------------------------------------------------------

function parseOptions(argv) {
  const options = {};
  for (const arg of argv) {
    const match = /^--([a-z-]+)=(.*)$/.exec(arg);
    if (match) options[match[1]] = match[2];
  }
  return options;
}

async function main() {
  const [, , phase = "env", ...rest] = process.argv;
  const options = parseOptions(rest);

  const phases = { env: phaseEnv, translate: phaseTranslate, send: phaseSend, nine: phaseNine, limits: phaseLimits, webhook: phaseWebhook };
  const run = phase === "all" ? Object.values(phases) : [phases[phase]];

  if (run.some((fn) => !fn)) {
    console.error(`Phase inconnue: ${phase}. Valides: ${Object.keys(phases).join(", ")}, all`);
    process.exit(2);
  }

  for (const fn of run) {
    try {
      await fn(options);
    } catch (error) {
      record(phase, "exception", "aucune exception", clip(error?.message || error), false);
    }
  }

  const file = writeReport();
  const failed = rows.filter((row) => !row.ok);

  for (const row of rows) {
    console.log(`${row.ok ? "OK  " : "FAIL"}  ${row.id}  ${row.name}  ->  ${clip(row.actual, 100)}`);
  }
  console.log(`\n${rows.length - failed.length}/${rows.length} cas OK — rapport: ${file}`);
  process.exit(failed.length ? 1 : 0);
}

main();
