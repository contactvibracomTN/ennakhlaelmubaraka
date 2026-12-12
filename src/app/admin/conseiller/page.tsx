import { redirect } from "next/navigation";
import { getConsoleRole } from "@/lib/wa/console-auth";
import { isWaDatabaseConfigured, listConversations } from "@/lib/wa/store";
import { InboxView } from "./components/inbox-view";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Console Nakhla — Boîte",
  robots: { index: false, follow: false },
};

export default async function ConsoleInboxPage() {
  const role = await getConsoleRole();
  if (!role) redirect("/admin/conseiller/login");

  const db = isWaDatabaseConfigured();
  const conversations = db ? await listConversations() : [];

  return (
    <InboxView
      role={role}
      db={db}
      conversations={JSON.parse(JSON.stringify(conversations))}
    />
  );
}
