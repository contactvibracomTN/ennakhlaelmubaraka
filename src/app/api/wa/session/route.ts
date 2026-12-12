import { getConsoleRole } from "@/lib/wa/console-auth";

export const dynamic = "force-dynamic";

/** GET /api/wa/session — rôle courant (ou 401). */
export async function GET() {
  const role = await getConsoleRole();
  if (!role) {
    return Response.json({ ok: false, error: "non-authentifie" }, { status: 401 });
  }
  return Response.json({ ok: true, role });
}
