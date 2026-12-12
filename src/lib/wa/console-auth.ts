/**
 * Console conseiller/commercial — authentification par PIN.
 *
 * Modèle validé (12/12/2026) : 2 PINs distincts (commercial / conseiller),
 * cookie HMAC httpOnly avec claim `role`, limite de tentatives par IP
 * (anti-brute force). L'accès n'est PAS lié au numéro WhatsApp : révocation
 * = changer le PIN dans `.env.local` (Vercel : variables d'environnement).
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getAdminSecret } from "@/lib/admin/secrets";
import type { WaRole } from "./store";

export const CONSOLE_COOKIE = "__nakhla_wa_console";
/** 30 jours */
export const CONSOLE_TTL_MS = 30 * 24 * 3600 * 1000;

function sign(payload: string): string {
  return createHmac("sha256", getAdminSecret()).update(payload).digest("base64url");
}

/** Génère les PINs de secours une seule fois en local (comme ADMIN_PASSWORD). */
export function getConsolePins(): { commercial: string; conseiller: string; generated: boolean } {
  const commercial = process.env.CONSOLE_PIN_COMMERCIAL?.trim();
  const conseiller = process.env.CONSOLE_PIN_CONSEILLER?.trim();
  if (commercial && conseiller) return { commercial, conseiller, generated: false };
  throw new Error(
    "CONSOLE_PIN_COMMERCIAL et CONSOLE_PIN_CONSEILLER sont requis dans l'environnement.",
  );
}

export function createSessionToken(role: WaRole): string {
  const payload = `${role}.${Date.now()}.${Math.random().toString(36).slice(2)}`;
  return `${payload}.${sign(payload)}`;
}

export function verifySessionToken(token: string | undefined): WaRole | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 4) return null;
  const [role, ts, rnd, sig] = parts;
  if (role !== "commercial" && role !== "conseiller") return null;
  const age = Date.now() - Number(ts);
  if (!Number.isFinite(age) || age < 0 || age > CONSOLE_TTL_MS) return null;
  const expected = Buffer.from(sign(`${role}.${ts}.${rnd}`));
  const actual = Buffer.from(sig ?? "");
  if (expected.length !== actual.length) return null;
  if (!timingSafeEqual(expected, actual)) return null;
  return role;
}

/** Rôle courant de la requête (server components + routes). */
export async function getConsoleRole(): Promise<WaRole | null> {
  const store = await cookies();
  return verifySessionToken(store.get(CONSOLE_COOKIE)?.value);
}

/* ------------------------------------------------------------------ */
/* Anti-brute force (par IP, mémoire du processus)                      */
/* ------------------------------------------------------------------ */

const attempts = new Map<string, { count: number; resetAt: number }>();
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 10 * 60 * 1000;

export function checkRateLimit(ip: string): { ok: boolean; retryInSec?: number } {
  const now = Date.now();
  const a = attempts.get(ip);
  if (!a || a.resetAt < now) return { ok: true };
  if (a.count >= MAX_ATTEMPTS) {
    return { ok: false, retryInSec: Math.ceil((a.resetAt - now) / 1000) };
  }
  return { ok: true };
}

export function recordFailure(ip: string): void {
  const now = Date.now();
  const a = attempts.get(ip);
  if (!a || a.resetAt < now) {
    attempts.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return;
  }
  a.count += 1;
}

export function clearFailures(ip: string): void {
  attempts.delete(ip);
}

/** Comparaison à temps constant du PIN soumis. */
export function pinMatches(submitted: string, role: WaRole): boolean {
  const pins = getConsolePins();
  const expected = role === "commercial" ? pins.commercial : pins.conseiller;
  const a = Buffer.from(submitted);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function ipFromRequest(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return request.headers.get("x-real-ip") ?? "local";
}
