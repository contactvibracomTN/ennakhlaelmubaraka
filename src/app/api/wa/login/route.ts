import { cookies } from "next/headers";
import {
  CONSOLE_COOKIE,
  CONSOLE_TTL_MS,
  checkRateLimit,
  clearFailures,
  createSessionToken,
  ipFromRequest,
  pinMatches,
  recordFailure,
} from "@/lib/wa/console-auth";
import type { WaRole } from "@/lib/wa/store";

export const dynamic = "force-dynamic";

/** POST /api/wa/login — { pin } → cookie console (rôle commercial ou conseiller). */
export async function POST(request: Request) {
  const ip = ipFromRequest(request);
  const limit = checkRateLimit(ip);
  if (!limit.ok) {
    return Response.json(
      { ok: false, error: "trop-de-tentatives", retryInSec: limit.retryInSec },
      { status: 429 },
    );
  }

  let pin = "";
  try {
    const body = (await request.json()) as { pin?: string };
    pin = String(body.pin ?? "");
  } catch {
    return Response.json({ ok: false, error: "json-invalide" }, { status: 400 });
  }
  if (!pin) {
    return Response.json({ ok: false, error: "pin-requis" }, { status: 400 });
  }

  let role: WaRole | null = null;
  for (const r of ["commercial", "conseiller"] as WaRole[]) {
    try {
      if (pinMatches(pin, r)) {
        role = r;
        break;
      }
    } catch {
      // PINs manquants côté serveur
      return Response.json(
        { ok: false, error: "pins-non-configurees" },
        { status: 500 },
      );
    }
  }
  if (!role) {
    recordFailure(ip);
    return Response.json({ ok: false, error: "pin-invalide" }, { status: 401 });
  }

  clearFailures(ip);
  const store = await cookies();
  store.set(CONSOLE_COOKIE, createSessionToken(role), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: Math.floor(CONSOLE_TTL_MS / 1000),
  });
  return Response.json({ ok: true, role });
}
