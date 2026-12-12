import { getConsoleRole } from "@/lib/wa/console-auth";
import {
  getConversation,
  getMessages,
  isWaDatabaseConfigured,
  markRead,
} from "@/lib/wa/store";

export const dynamic = "force-dynamic";

/** GET /api/wa/messages?wa_id=… — 80 derniers messages + conversation (rôle requis). */
export async function GET(request: Request) {
  const role = await getConsoleRole();
  if (!role) {
    return Response.json({ ok: false, error: "non-authentifie" }, { status: 401 });
  }
  const waId = new URL(request.url).searchParams.get("wa_id")?.replace(/[^0-9]/g, "") ?? "";
  if (!waId) {
    return Response.json({ ok: false, error: "wa_id-requis" }, { status: 400 });
  }
  if (!isWaDatabaseConfigured()) {
    return Response.json({ ok: true, messages: [], conversation: null, db: false });
  }
  const [conversation, messages] = await Promise.all([
    getConversation(waId),
    getMessages(waId),
  ]);
  await markRead(waId);
  return Response.json({ ok: true, conversation, messages, db: true });
}
