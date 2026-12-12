"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { WaConversation, WaMessage } from "@/lib/wa/store";

const FLAGS: Record<string, string> = {
  ar: "🇸🇦", fr: "🇫🇷", en: "🇬🇧", tr: "🇹🇷", ur: "🇵🇰", bn: "🇧🇩", id: "🇮🇩", ms: "🇲🇾", "zh-CN": "🇨🇳",
};

const ORDER_STEPS: [string, string][] = [
  ["paiement_recu", "Paiement reçu"],
  ["prepare", "Préparé"],
  ["expedie", "Expédié"],
  ["livre", "Livré"],
];

function clock(iso: Date | string): string {
  return new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

/** Fenêtre 24 h : ouverte si le client a écrit dans les dernières 24 h. */
function windowState(lastClientAt: Date | string | null): { open: boolean; remaining: string } {
  if (!lastClientAt) return { open: false, remaining: "" };
  const ms = new Date(lastClientAt).getTime() + 24 * 3600 * 1000 - Date.now();
  if (ms <= 0) return { open: false, remaining: "" };
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return { open: true, remaining: `${h} h ${String(m).padStart(2, "0")}` };
}

const OWNER_LABEL: Record<string, string> = {
  ia: "IA auto",
  commercial: "Commercial",
  conseiller: "Conseiller",
};

export function ChatView({
  waId,
  role,
  conversation,
  messages,
  db,
}: {
  waId: string;
  role: string;
  conversation: WaConversation | null;
  messages: WaMessage[];
  db: boolean;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState("");
  const [busyStatus, setBusyStatus] = useState("");

  useEffect(() => {
    const t = setInterval(() => router.refresh(), 10000);
    return () => clearInterval(t);
  }, [router]);

  const win = windowState(conversation?.dernier_msg_client_at ?? null);
  const owner = conversation?.owner ?? "ia";
  const orderActive = ["confirmee", "paiement_recu", "prepare", "expedie"].includes(
    conversation?.order_status ?? "",
  );

  async function send() {
    const text = draft.trim();
    if (!text) return;
    setSending(true);
    setNotice("");
    try {
      const res = await fetch("/api/wa/reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wa_id: waId, text_ar: text }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (data.ok) {
        setDraft("");
        router.refresh();
      } else {
        setNotice("Échec de l'envoi — le message est enregistré, réessayez.");
      }
    } catch {
      setNotice("Erreur réseau.");
    } finally {
      setSending(false);
    }
  }

  async function takeover(owner: string) {
    await fetch("/api/wa/takeover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ wa_id: waId, owner }),
    });
    setNotice(owner === "ia" ? "L'IA reprend la main." : `Vous avez la main (${OWNER_LABEL[owner] ?? owner}).`);
    router.refresh();
  }

  async function setStatut(statut: string) {
    setBusyStatus(statut);
    await fetch("/api/wa/order-status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ wa_id: waId, statut }),
    });
    setBusyStatus("");
    router.refresh();
  }

  return (
    <div className="mx-auto flex h-dvh max-w-lg flex-col bg-neutral-50">
      {/* En-tête conversation */}
      <header className="bg-emerald-900 px-3 py-2 text-white">
        <div className="flex items-center gap-2">
          <Link href="/admin/conseiller" className="px-1 text-xl leading-none text-emerald-200">
            ‹
          </Link>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold">
              {conversation?.profile_name || waId}
            </p>
            <p className="text-[11px] text-emerald-200">
              +{waId} · {FLAGS[conversation?.lang ?? ""] ?? "🏳️"} {conversation?.lang || "—"} ·{" "}
              {OWNER_LABEL[owner] ?? owner}
            </p>
          </div>
          {owner === "ia" ? (
            <button
              onClick={() => takeover(role)}
              className="rounded-full bg-amber-200 px-3 py-1 text-[11px] font-bold text-emerald-950"
            >
              ✋ Prendre la main
            </button>
          ) : (
            <button
              onClick={() => takeover("ia")}
              className="rounded-full bg-neutral-200 px-3 py-1 text-[11px] font-bold text-neutral-700"
            >
              🤖 Rendre à l&apos;IA
            </button>
          )}
        </div>
      </header>

      {/* Bandeaux */}
      {win.open ? (
        <div className="bg-amber-100 px-3 py-1 text-center text-[11px] font-bold text-amber-800">
          ⏳ Fenêtre 24 h ouverte · reste {win.remaining}
        </div>
      ) : (
        <div className="bg-rose-100 px-3 py-1 text-center text-[11px] font-bold text-rose-800">
          ⛔ Fenêtre 24 h fermée — le texte libre ne partira pas tant que le client n&apos;écrit pas
        </div>
      )}

      {/* Fil */}
      <div className="flex-1 space-y-2 overflow-y-auto px-3 py-3">
        {!db ? (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-center text-xs text-amber-800">
            Base non configurée — aucun historique à afficher.
          </p>
        ) : null}
        {db && messages.length === 0 ? (
          <p className="text-center text-xs text-neutral-400">
            Aucun message journalisé pour l&apos;instant (l&apos;alimentation n8n → console
            se connecte à l&apos;étape suivante).
          </p>
        ) : null}
        {messages.map((m) => {
          if (m.direction === "in") {
            return (
              <div key={m.id} className="max-w-[85%]">
                <div className="rounded-xl rounded-tl-sm border border-neutral-200 bg-white px-3 py-2 text-[13px] shadow-sm">
                  {m.text_original}
                </div>
                {m.text_ar && m.lang !== "ar" ? (
                  <div className="ml-2 mt-1 rounded-r-lg border-l-2 border-emerald-700 bg-emerald-50 px-2 py-1">
                    <span className="text-[8px] font-bold uppercase tracking-wider text-emerald-800">
                      Traduction AR
                    </span>
                    <p dir="rtl" lang="ar" className="mt-0.5 text-[13px] leading-relaxed text-emerald-950">
                      {m.text_ar}
                    </p>
                  </div>
                ) : null}
                <p className="mt-0.5 text-right text-[9px] text-neutral-400">{clock(m.created_at)}</p>
              </div>
            );
          }
          return (
            <div key={m.id} className="ml-auto max-w-[85%]">
              <div className="rounded-xl rounded-tr-sm bg-emerald-100 px-3 py-2 text-[13px] shadow-sm">
                <p dir="rtl" lang="ar" className="leading-relaxed">
                  {m.text_ar}
                </p>
              </div>
              <p className="mt-0.5 text-right text-[9px] text-neutral-400">
                {m.author === "ia" ? "🤖 IA auto" : "👤 Vous"} · {clock(m.created_at)}
                {m.status === "failed" ? " · ⚠️ échec" : ""}
              </p>
            </div>
          );
        })}
      </div>

      {/* Suivi de commande */}
      {orderActive ? (
        <div className="flex gap-2 overflow-x-auto border-t border-neutral-200 bg-white px-3 py-2">
          {ORDER_STEPS.map(([statut, label]) => {
            const done =
              statut === "paiement_recu"
                ? ["paiement_recu", "prepare", "expedie", "livre"].includes(conversation?.order_status ?? "")
                : statut === "prepare"
                  ? ["prepare", "expedie", "livre"].includes(conversation?.order_status ?? "")
                  : statut === "expedie"
                    ? ["expedie", "livre"].includes(conversation?.order_status ?? "")
                    : conversation?.order_status === "livre";
            return (
              <button
                key={statut}
                disabled={done || busyStatus === statut}
                onClick={() => setStatut(statut)}
                className={`whitespace-nowrap rounded-full px-3 py-1 text-[11px] font-bold transition ${
                  done
                    ? "bg-emerald-200 text-emerald-800"
                    : "bg-emerald-900 text-white disabled:opacity-40"
                }`}
              >
                {done ? "✓ " : ""}
                {label}
              </button>
            );
          })}
        </div>
      ) : null}

      {notice ? (
        <p className="bg-neutral-100 px-3 py-1 text-center text-[11px] text-neutral-600">{notice}</p>
      ) : null}

      {/* Composeur */}
      <div className="flex items-end gap-2 border-t border-neutral-200 bg-white px-3 py-2 pb-4">
        <textarea
          dir="rtl"
          lang="ar"
          rows={2}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="اكتب الرد بالعربية…"
          className="flex-1 resize-none rounded-xl border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
        />
        <button
          onClick={send}
          disabled={sending || !draft.trim()}
          className="grid h-10 w-10 flex-none place-items-center rounded-full bg-emerald-800 text-white disabled:opacity-40"
          aria-label="Envoyer"
        >
          ➤
        </button>
      </div>
    </div>
  );
}
