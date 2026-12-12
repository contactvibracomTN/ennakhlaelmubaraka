import { redirect } from "next/navigation";
import { getConsoleRole } from "@/lib/wa/console-auth";
import {
  getConversation,
  getMessages,
  isWaDatabaseConfigured,
} from "@/lib/wa/store";
import { ChatView } from "../components/chat-view";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Console Nakhla — Conversation",
  robots: { index: false, follow: false },
};

export default async function ConversationPage({
  params,
}: {
  params: Promise<{ waId: string }>;
}) {
  const role = await getConsoleRole();
  if (!role) redirect("/admin/conseiller/login");

  const { waId } = await params;
  const waIdClean = waId.replace(/[^0-9]/g, "");
  const db = isWaDatabaseConfigured();
  const [conversation, messages] = db
    ? await Promise.all([getConversation(waIdClean), getMessages(waIdClean)])
    : [null, []];

  return (
    <ChatView
      waId={waIdClean}
      role={role}
      conversation={conversation ? JSON.parse(JSON.stringify(conversation)) : null}
      messages={JSON.parse(JSON.stringify(messages))}
      db={db}
    />
  );
}
