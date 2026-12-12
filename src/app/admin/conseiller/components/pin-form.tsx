"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** Écran PIN de la console WhatsApp (commercial / conseiller). */
export function PinForm() {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError("");
    try {
      const res = await fetch("/api/wa/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; retryInSec?: number };
      if (data.ok) {
        router.replace("/admin/conseiller");
        router.refresh();
        return;
      }
      if (data.error === "trop-de-tentatives") {
        setError(`Trop de tentatives — réessayez dans ${Math.ceil((data.retryInSec ?? 60) / 60)} min.`);
      } else if (data.error === "pins-non-configurees") {
        setError("PINs non configurés sur le serveur (CONSOLE_PIN_*).");
      } else {
        setError("Code incorrect.");
      }
    } catch {
      setError("Erreur réseau.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div>
        <label
          htmlFor="pin"
          className="mb-1 block text-[12px] font-semibold uppercase tracking-wide text-emerald-900"
        >
          Code d&apos;accès
        </label>
        <input
          id="pin"
          name="pin"
          type="password"
          inputMode="numeric"
          autoComplete="current-password"
          required
          autoFocus
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          className="w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 text-center text-lg font-bold tracking-[0.4em] outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200"
        />
      </div>
      {error ? (
        <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700">
          ✗ {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white transition hover:bg-emerald-800 disabled:opacity-60"
      >
        {pending ? "Connexion…" : "Entrer"}
      </button>
    </form>
  );
}
