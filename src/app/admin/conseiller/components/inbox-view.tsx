"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { WaConversation } from "@/lib/wa/store";

type Filter = "traiter" | "commandes" | "exceptions" | "ia" | "tous";

const ORDER_ACTIVE = ["confirmee", "paiement_recu", "prepare", "expedie"];

const FLAGS: Record<string, string> = {
  ar: "🇸🇦",
  fr: "🇫🇷",
  en: "🇬🇧",
  tr: "🇹🇷",
  ur: "🇵🇰",
  bn: "🇧🇩",
  id: "🇮🇩",
  ms: "🇲🇾",
  "zh-CN": "🇨🇳",
};

function flag(lang: string): string {
  return FLAGS[lang] ?? "🏳️";
}

function initials(name: string): string {
  return (name || "Client")
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("") || "C";
}

function since(iso: Date | string | null): string {
  if (!iso) return "—";
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "à l'instant";
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h`;
  return `${Math.floor(h / 24)} j`;
}

const ETAPE_LABEL: Record<string, string> = {
  nouveau: "Nouveau",
  prix_demande: "Prix demandé",
  prix_envoye: "Prix envoyé",
  commande_formulee: "Commande",
  commande_confirmee_attente_adresse: "Attente adresse",
  commande_confirmee: "Commande confirmée",
  cloture: "Clôturé",
  perdu: "Perdu",
  optout: "Opt-out",
};

const ORDER_LABEL: Record<string, string> = {
  confirmee: "Commande confirmée",
  paiement_recu: "Paiement reçu",
  prepare: "Préparé",
  expedie: "Expédié",
  livre: "Livré",
};

function Badge({ tone, children }: { tone: "gold" | "green" | "blue" | "red" | "gray"; children: React.ReactNode }) {
  const tones = {
    gold: "bg-amber-100 text-amber-800",
    green: "bg-emerald-100 text-emerald-800",
    blue: "bg-sky-100 text-sky-800",
    red: "bg-rose-100 text-rose-800",
    gray: "bg-neutral-100 text-neutral-600",
  } as const;
  return (
    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${tones[tone]}`}>
      {children}
    </span>
  );
}

export function InboxView({
  role,
  db,
  conversations,
}: {
  role: string;
  db: boolean;
  conversations: WaConversation[];
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("traiter");
  const [now, setNow] = useState(0);

  // Rafraîchit la liste toutes les 15 s (nouvelles conversations IA/humains)
  useEffect(() => {
    const t = setInterval(() => router.refresh(), 15000);
    const n = setInterval(() => setNow((x) => x + 1), 30000);
    return () => {
      clearInterval(t);
      clearInterval(n);
    };
  }, [router]);

  const counts = useMemo(() => {
    const traiter = conversations.filter(
      (c) => c.unread || c.needs_human || ORDER_ACTIVE.includes(c.order_status),
    ).length;
    const commandes = conversations.filter((c) => ORDER_ACTIVE.includes(c.order_status)).length;
    const exceptions = conversations.filter((c) => c.needs_human).length;
    const ia = conversations.filter((c) => c.owner === "ia").length;
    return { traiter, commandes, exceptions, ia, tous: conversations.length };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversations, now]);

  const rows = useMemo(() => {
    switch (filter) {
      case "traiter":
        return conversations.filter(
          (c) => c.unread || c.needs_human || ORDER_ACTIVE.includes(c.order_status),
        );
      case "commandes":
        return conversations.filter((c) => ORDER_ACTIVE.includes(c.order_status));
      case "exceptions":
        return conversations.filter((c) => c.needs_human);
      case "ia":
        return conversations.filter((c) => c.owner === "ia");
      default:
        return conversations;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversations, filter, now]);

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col bg-neutral-50">
      {/* En-tête */}
      <header className="flex items-center gap-3 bg-emerald-900 px-4 py-3 text-white">
        <div className="grid h-9 w-9 place-items-center rounded-full bg-amber-200 font-bold text-emerald-900">
          N
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold">Nakhla · {role === "conseiller" ? "Conseiller" : "Commercial"}</p>
          <p className="text-[11px] text-emerald-200">
            <span className="font-bold text-emerald-300">●</span> en ligne · +966 59 610 1097 ·{" "}
            <span className="font-bold text-emerald-300">routine auto</span>
          </p>
        </div>
        <button
          onClick={async () => {
            await fetch("/api/wa/logout", { method: "POST" });
            router.replace("/admin/conseiller/login");
          }}
          className="text-[11px] text-emerald-200 underline"
        >
          Quitter
        </button>
      </header>

      {/* Avertissement base de données */}
      {!db ? (
        <div className="mx-4 mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Base de données non configurée (DATABASE_URL). La console affiche un
          état vide ; les conversations arriveront dès la connexion Neon.
        </div>
      ) : null}

      {/* Filtres */}
      <nav className="flex gap-2 overflow-x-auto px-4 py-3">
        {(
          [
            ["traiter", `À traiter ${counts.traiter}`],
            ["commandes", `Commandes ${counts.commandes}`],
            ["exceptions", `Exceptions ${counts.exceptions}`],
            ["ia", `IA ${counts.ia}`],
            ["tous", `Tous ${counts.tous}`],
          ] as [Filter, string][]
        ).map(([f, label]) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold transition ${
              filter === f
                ? "bg-emerald-900 text-white"
                : "bg-white text-neutral-600 ring-1 ring-neutral-200"
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {/* Liste */}
      <ul className="flex-1 divide-y divide-neutral-200 px-2">
        {rows.length === 0 ? (
          <li className="px-4 py-10 text-center text-sm text-neutral-400">
            Aucune conversation dans cette file.
          </li>
        ) : null}
        {rows.map((c) => (
          <li key={c.wa_id}>
            <Link
              href={`/admin/conseiller/${c.wa_id}`}
              className={`flex gap-3 px-3 py-3 transition hover:bg-white ${c.unread ? "bg-white" : ""}`}
            >
              <div className="grid h-10 w-10 flex-none place-items-center rounded-full bg-amber-100 text-xs font-bold text-amber-900">
                {initials(c.profile_name)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-semibold text-emerald-950">
                    {c.profile_name || c.wa_id}
                  </p>
                  <span className="text-[10px] text-neutral-400">{flag(c.lang)} {c.lang}</span>
                  <span className="ml-auto text-[10px] text-neutral-400">{since(c.updated_at)}</span>
                </div>
                <p className="mt-0.5 truncate text-xs text-neutral-500">
                  {c.last_msg || "—"}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-1">
                  {c.etape ? <Badge tone="gold">{ETAPE_LABEL[c.etape] ?? c.etape}</Badge> : null}
                  {c.order_status ? (
                    <Badge tone={ORDER_ACTIVE.includes(c.order_status) ? "green" : "gray"}>
                      {ORDER_LABEL[c.order_status] ?? c.order_status}
                    </Badge>
                  ) : null}
                  {c.needs_human ? <Badge tone="red">Exception</Badge> : null}
                  {c.owner === "ia" ? <Badge tone="green">IA auto</Badge> : null}
                  {c.owner === "conseiller" ? <Badge tone="blue">Conseiller</Badge> : null}
                  {c.owner === "commercial" ? <Badge tone="blue">Commercial</Badge> : null}
                </div>
              </div>
              {c.unread ? <span className="mt-2 h-2 w-2 flex-none rounded-full bg-emerald-700" /> : null}
            </Link>
          </li>
        ))}
      </ul>

      <footer className="border-t border-neutral-200 bg-white px-4 py-3 text-center text-[11px] text-neutral-400">
        Les réponses de routine partent seules (IA) — cette console supervise et
        traite commandes &amp; exceptions.
      </footer>
    </div>
  );
}
