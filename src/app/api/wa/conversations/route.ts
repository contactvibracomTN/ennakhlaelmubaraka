import { getConsoleRole } from "@/lib/wa/console-auth";
import { isWaDatabaseConfigured, listConversations } from "@/lib/wa/store";

export const dynamic = "force-dynamic";

/** GET /api/wa/conversations — liste complète (rôle requis). */
export async function GET() {
  const role = await getConsoleRole();
  if (!role) {
    return Response.json({ ok: false, error: "non-authentifie" }, { status: 401 });
  }
  if (!isWaDatabaseConfigured()) {
    return Response.json({ ok: true, conversations: [], db: false });
  }
  const conversations = await listConversations();
  return Response.json({ ok: true, conversations, db: true });
}
