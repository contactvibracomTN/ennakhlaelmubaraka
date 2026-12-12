import { cookies } from "next/headers";
import { CONSOLE_COOKIE } from "@/lib/wa/console-auth";

export const dynamic = "force-dynamic";

/** POST /api/wa/logout — déconnexion console. */
export async function POST() {
  const store = await cookies();
  store.delete(CONSOLE_COOKIE);
  return Response.json({ ok: true });
}

/** GET /api/wa/logout — lien "Quitter" : déconnexion + retour à l'écran PIN. */
export async function GET(request: Request) {
  const store = await cookies();
  store.delete(CONSOLE_COOKIE);
  const url = new URL(request.url);
  return Response.redirect(new URL("/admin/conseiller/login", url.origin), 302);
}
