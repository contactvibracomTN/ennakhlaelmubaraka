import { getConsoleRole } from "@/lib/wa/console-auth";
import { isWaDatabaseConfigured, setOrderStatus } from "@/lib/wa/store";

export const dynamic = "force-dynamic";

const STATUTS = ["paiement_recu", "prepare", "expedie", "livre"] as const;
type Statut = (typeof STATUTS)[number];

/**
 * POST /api/wa/order-status — { wa_id, statut } : suivi de commande
 * (conseiller ou commercial). Statuts : paiement_recu, prepare, expedie, livre.
 */
export async function POST(request: Request) {
  const role = await getConsoleRole();
  if (!role) {
    return Response.json({ ok: false, error: "non-authentifie" }, { status: 401 });
  }
  let body: { wa_id?: string; statut?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ ok: false, error: "json-invalide" }, { status: 400 });
  }
  const waId = String(body.wa_id ?? "").replace(/[^0-9]/g, "");
  const statut = String(body.statut ?? "") as Statut;
  if (!waId || !STATUTS.includes(statut)) {
    return Response.json({ ok: false, error: "wa_id-et-statut-valides-requis" }, { status: 400 });
  }
  if (!isWaDatabaseConfigured()) {
    return Response.json({ ok: false, error: "database-absente" }, { status: 503 });
  }
  await setOrderStatus(waId, statut);
  return Response.json({ ok: true, statut });
}
