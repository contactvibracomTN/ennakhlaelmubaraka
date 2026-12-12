import {
  insertMessage,
  isWaDatabaseConfigured,
  upsertConversation,
} from "@/lib/wa/store";

export const dynamic = "force-dynamic";

/**
 * POST /api/wa/ingest — alimenté par n8n (entrant + sortant + auto IA).
 * Header requis : `x-nakhla-secret`.
 * Body : { messages?: MessageInput[], conversation?: ConversationPatch }
 */
export async function POST(request: Request) {
  const secret = process.env.NAKHLA_WEBHOOK_SECRET?.trim();
  const provided = request.headers.get("x-nakhla-secret")?.trim();
  if (!secret || provided !== secret) {
    return Response.json({ ok: false, error: "secret-invalide" }, { status: 401 });
  }

  let body: { messages?: unknown; conversation?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ ok: false, error: "json-invalide" }, { status: 400 });
  }

  if (!isWaDatabaseConfigured()) {
    return Response.json({ ok: false, error: "database-absente" }, { status: 503 });
  }

  const messages = Array.isArray(body.messages) ? body.messages : body.messages ? [body.messages] : [];
  let inserted = 0;
  for (const raw of messages) {
    const m = raw as Record<string, unknown>;
    const waId = String(m.wa_id ?? "").replace(/[^0-9]/g, "");
    if (!waId) continue;
    const ok = await insertMessage({
      wa_id: waId,
      direction: m.direction === "out" ? "out" : "in",
      author: (["client", "commercial", "conseiller", "ia"] as const).includes(
        m.author as "client",
      )
        ? (m.author as "client" | "commercial" | "conseiller" | "ia")
        : "client",
      text_original: String(m.text_original ?? ""),
      text_ar: String(m.text_ar ?? ""),
      lang: String(m.lang ?? ""),
      wamid: m.wamid ? String(m.wamid) : null,
      intent: m.intent ? String(m.intent) : null,
      action: m.action ? String(m.action) : null,
      confidence: m.confidence ? String(m.confidence) : null,
      status: String(m.status ?? "sent"),
    });
    if (ok) inserted += 1;
  }

  const c = (body.conversation ?? {}) as Record<string, unknown>;
  const convId = String(c.wa_id ?? "").replace(/[^0-9]/g, "");
  if (convId) {
    await upsertConversation({
      wa_id: convId,
      profile_name: c.profile_name ? String(c.profile_name) : undefined,
      lang: c.lang ? String(c.lang) : undefined,
      etape: c.etape ? String(c.etape) : undefined,
      owner: (["ia", "commercial", "conseiller"] as const).includes(c.owner as "ia")
        ? (c.owner as "ia" | "commercial" | "conseiller")
        : undefined,
      needs_human: typeof c.needs_human === "boolean" ? c.needs_human : undefined,
      order_ref: c.order_ref ? String(c.order_ref) : undefined,
      payment_status: c.payment_status ? String(c.payment_status) : undefined,
      order_status: c.order_status ? String(c.order_status) : undefined,
      unread: typeof c.unread === "boolean" ? c.unread : undefined,
      last_msg: c.last_msg ? String(c.last_msg) : undefined,
    });
  }

  return Response.json({ ok: true, inserted });
}
