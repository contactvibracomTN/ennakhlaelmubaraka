import { redirect } from "next/navigation";
import { getConsoleRole } from "@/lib/wa/console-auth";
import { PinForm } from "../components/pin-form";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Console Nakhla — Connexion",
  robots: { index: false, follow: false },
};

export default async function ConsoleLoginPage() {
  if (await getConsoleRole()) redirect("/admin/conseiller");

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-10">
      <div className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm">
        <h1 className="mb-1 text-xl font-bold text-emerald-950">🌴 Nakhla · Console</h1>
        <p className="mb-5 text-sm text-neutral-500">
          WhatsApp de la boutique — accès réservé. Entrez votre code, puis
          ajoutez la page à l&apos;écran d&apos;accueil pour l&apos;installer comme une app.
        </p>
        <PinForm />
      </div>
    </div>
  );
}
