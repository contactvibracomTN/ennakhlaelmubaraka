import { getConsoleRole } from "@/lib/wa/console-auth";
import {
  insertMessage,
  isWaDatabaseConfigured,
  upsertConversation,
} from "@/lib/wa/store";

export const dynamic = "force-dynamic";

/**
 * POST /api/wa/reply — { wa_id, text_ar } envoyé par le rôle courant.
 * → webhook n8n sortant (traduction AR → langue du client) → Cloud API.
 * Le message est journalisé avec `author=<rôle>` et la conversation passe
 * en propriétaire = l'humain (prise de main implicite).
 */
export async function POST(request: Request) {
  const role = await getConsoleRole();
  if (!role) {
    return Response.json({ ok: false, error: "non-authentifie" }, { status: 401 });
  }

  let body: { wa_id?: string; text_ar?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ ok: false, error: "json-invalide" }, { status: 400 });
  }
  const waId = String(body.wa_id ?? "").replace(/[^0-9]/g, "");
  const textAr = String(body.text_ar ?? "").trim();
  if (!waId || !textAr) {
    return Response.json({ ok: false, error: "wa_id-et-text_ar-requis" }, { status: 400 });
  }

  const url = process.env.NAKHLA_WEBHOOK_URL?.trim();
  const secret = process.env.NAKHLA_WEBHOOK_SECRET?.trim();
  if (!url || !secret) {
    return Response.json({ ok: false, error: "webhook-non-configure" }, { status: 500 });
  }

  let webhookOk = false;
  let webhookStatus = 0;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-nakhla-secret": secret },
      body: JSON.stringify({
        wa_number: waId,
        advisor_text_ar: textAr,
        author: role,
        source: "console",
      }),
      signal: AbortSignal.timeout(30_000),
    });
    webhookStatus = res.status;
    webhookOk = res.ok;
  } catch {
    webhookOk = false;
  }

  if (isWaDatabaseConfigured()) {
    // L'envoi réussi est journalisé par le workflow sortant (texte final traduit
    // + wamid Meta). Ici on ne journalise qu'en cas d'échec pour ne rien perdre.
    if (!webhookOk) {
      await insertMessage({
        wa_id: waId,
        direction: "out",
        author: role,
        text_original: "",
        text_ar: textAr,
        lang: "ar",
        status: "failed",
      });
    }
    await upsertConversation({
      wa_id: waId,
      owner: role,
      unread: false,
      dernier_msg_magasin_at: webhookOk ? new Date() : undefined,
    });
  }

  if (!webhookOk) {
    return Response.json(
      { ok: false, error: "envoi-echoue", webhookStatus },
      { status: 502 },
    );
  }
  return Response.json({ ok: true, author: role });
}
