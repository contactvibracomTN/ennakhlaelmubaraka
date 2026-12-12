import { getConsoleRole } from "@/lib/wa/console-auth";
import { isWaDatabaseConfigured, setOwner } from "@/lib/wa/store";

export const dynamic = "force-dynamic";

/**
 * POST /api/wa/takeover — { wa_id } : le rôle courant prend la main.
 * L'IA se tait sur ce fil tant que le propriétaire reste humain.
 */
export async function POST(request: Request) {
  const role = await getConsoleRole();
  if (!role) {
    return Response.json({ ok: false, error: "non-authentifie" }, { status: 401 });
  }
  let body: { wa_id?: string; owner?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ ok: false, error: "json-invalide" }, { status: 400 });
  }
  const waId = String(body.wa_id ?? "").replace(/[^0-9]/g, "");
  const owner = String(body.owner ?? role);
  if (!waId || !["ia", "commercial", "conseiller"].includes(owner)) {
    return Response.json({ ok: false, error: "wa_id-et-owner-valides-requis" }, { status: 400 });
  }
  if (!isWaDatabaseConfigured()) {
    return Response.json({ ok: false, error: "database-absente" }, { status: 503 });
  }
  await setOwner(waId, owner as "ia" | "commercial" | "conseiller");

  // Synchronise n8n (staticData) pour que l'IA se taise sur ce fil : webhook console-owner.
  const ownerUrl = process.env.WA_N8N_OWNER_URL?.trim();
  const secret = process.env.NAKHLA_WEBHOOK_SECRET?.trim();
  let n8nSynced = false;
  if (ownerUrl && secret) {
    try {
      const res = await fetch(ownerUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-nakhla-secret": secret },
        body: JSON.stringify({ wa_id: waId, owner }),
        signal: AbortSignal.timeout(10_000),
      });
      n8nSynced = res.ok;
    } catch {
      n8nSynced = false;
    }
  }
  return Response.json({ ok: true, owner, n8nSynced });
}
