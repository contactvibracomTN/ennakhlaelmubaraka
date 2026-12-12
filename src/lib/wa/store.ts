/**
 * WhatsApp console store — Neon Postgres (pooled connection).
 *
 * Mirrors the n8n automation state:
 *  - `wa_messages`      : every client / IA / human message (console log),
 *  - `wa_conversations` : one row per client (owner, needs_human, order state).
 *
 * The n8n workflows feed it through `POST /api/wa/ingest`
 * (secret header `x-nakhla-secret`). The console pages read it directly.
 * When `DATABASE_URL` is absent every function degrades to an empty state
 * (the console still renders, with no conversations).
 */
import { neon } from "@neondatabase/serverless";

type Sql = ReturnType<typeof neon>;

let client: Sql | null = null;
let schemaPromise: Promise<void> | null = null;

function getSql(): Sql | null {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return null;
  if (!client) client = neon(url);
  return client;
}

export function isWaDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

async function ensureSchema(sql: Sql): Promise<void> {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      await sql`CREATE TABLE IF NOT EXISTS wa_messages (
        id bigserial PRIMARY KEY,
        wa_id text NOT NULL,
        direction text NOT NULL,
        author text NOT NULL,
        text_original text NOT NULL DEFAULT '',
        text_ar text NOT NULL DEFAULT '',
        lang text NOT NULL DEFAULT '',
        wamid text,
        intent text,
        action text,
        confidence text,
        status text NOT NULL DEFAULT 'sent',
        created_at timestamptz NOT NULL DEFAULT now()
      )`;
      await sql`CREATE INDEX IF NOT EXISTS wa_messages_wa_created
        ON wa_messages (wa_id, created_at DESC)`;
      // l'ancien index partiel (WHERE wamid IS NOT NULL) empêchait ON CONFLICT
      await sql`DROP INDEX IF EXISTS wa_messages_wamid_uniq`;
      await sql`CREATE UNIQUE INDEX IF NOT EXISTS wa_messages_wamid_uniq
        ON wa_messages (wamid)`;
      await sql`CREATE TABLE IF NOT EXISTS wa_conversations (
        wa_id text PRIMARY KEY,
        profile_name text NOT NULL DEFAULT '',
        lang text NOT NULL DEFAULT '',
        etape text NOT NULL DEFAULT '',
        owner text NOT NULL DEFAULT 'ia',
        needs_human boolean NOT NULL DEFAULT false,
        order_ref text NOT NULL DEFAULT '',
        payment_status text NOT NULL DEFAULT '',
        order_status text NOT NULL DEFAULT '',
        unread boolean NOT NULL DEFAULT false,
        last_msg text NOT NULL DEFAULT '',
        dernier_msg_client_at timestamptz,
        dernier_msg_magasin_at timestamptz,
        relance_count int NOT NULL DEFAULT 0,
        statut_relance text NOT NULL DEFAULT 'actif',
        updated_at timestamptz NOT NULL DEFAULT now()
      )`;
    })().catch((e) => {
      schemaPromise = null;
      throw e;
    });
  }
  await schemaPromise;
}

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export type WaRole = "commercial" | "conseiller";
export type ConversationOwner = "ia" | "commercial" | "conseiller";

export interface WaConversation {
  wa_id: string;
  profile_name: string;
  lang: string;
  etape: string;
  owner: ConversationOwner;
  needs_human: boolean;
  order_ref: string;
  payment_status: string;
  order_status: string;
  unread: boolean;
  last_msg: string;
  dernier_msg_client_at: Date | string | null;
  dernier_msg_magasin_at: Date | string | null;
  relance_count: number;
  statut_relance: string;
  updated_at: Date | string;
}

export interface WaMessage {
  id: number;
  wa_id: string;
  direction: "in" | "out";
  author: "client" | "commercial" | "conseiller" | "ia";
  text_original: string;
  text_ar: string;
  lang: string;
  wamid: string | null;
  intent: string | null;
  action: string | null;
  confidence: string | null;
  status: string;
  created_at: Date | string;
}

export interface ConversationPatch {
  wa_id: string;
  profile_name?: string;
  lang?: string;
  etape?: string;
  owner?: ConversationOwner;
  needs_human?: boolean;
  order_ref?: string;
  payment_status?: string;
  order_status?: string;
  unread?: boolean;
  last_msg?: string;
  dernier_msg_magasin_at?: Date;
  statut_relance?: string;
}

/* ------------------------------------------------------------------ */
/* Reads                                                               */
/* ------------------------------------------------------------------ */

export async function listConversations(): Promise<WaConversation[]> {
  const sql = getSql();
  if (!sql) return [];
  await ensureSchema(sql);
  const rows = await sql`
    SELECT * FROM wa_conversations ORDER BY updated_at DESC LIMIT 200`;
  return rows as unknown as WaConversation[];
}

export async function getConversation(waId: string): Promise<WaConversation | null> {
  const sql = getSql();
  if (!sql) return null;
  await ensureSchema(sql);
  const rows = (await sql`
    SELECT * FROM wa_conversations WHERE wa_id = ${waId} LIMIT 1`) as Record<string, unknown>[];
  return (rows[0] as unknown as WaConversation) ?? null;
}

export async function getMessages(waId: string, limit = 80): Promise<WaMessage[]> {
  const sql = getSql();
  if (!sql) return [];
  await ensureSchema(sql);
  const rows = await sql`
    SELECT * FROM wa_messages WHERE wa_id = ${waId}
    ORDER BY created_at DESC LIMIT ${limit}`;
  return (rows as unknown as WaMessage[]).reverse();
}

/* ------------------------------------------------------------------ */
/* Writes                                                              */
/* ------------------------------------------------------------------ */

export interface MessageInput {
  wa_id: string;
  direction: "in" | "out";
  author: WaMessage["author"];
  text_original?: string;
  text_ar?: string;
  lang?: string;
  wamid?: string | null;
  intent?: string | null;
  action?: string | null;
  confidence?: string | null;
  status?: string;
}

/** Insert a message; deduplicated by wamid. Returns true when inserted. */
export async function insertMessage(m: MessageInput): Promise<boolean> {
  const sql = getSql();
  if (!sql) return false;
  await ensureSchema(sql);
  const res = (await sql`
    INSERT INTO wa_messages
      (wa_id, direction, author, text_original, text_ar, lang, wamid, intent, action, confidence, status)
    VALUES (
      ${m.wa_id}, ${m.direction}, ${m.author},
      ${m.text_original ?? ""}, ${m.text_ar ?? ""}, ${m.lang ?? ""},
      ${m.wamid ?? null}, ${m.intent ?? null}, ${m.action ?? null},
      ${m.confidence ?? null}, ${m.status ?? "sent"}
    )
    ON CONFLICT (wamid) DO NOTHING
    RETURNING id`) as unknown[];
  return res.length > 0;
}

/** Upsert a conversation with COALESCE semantics (only provided fields change). */
export async function upsertConversation(p: ConversationPatch): Promise<void> {
  const sql = getSql();
  if (!sql) return;
  await ensureSchema(sql);
  await sql`
    INSERT INTO wa_conversations (wa_id)
    VALUES (${p.wa_id})
    ON CONFLICT (wa_id) DO NOTHING`;
  await sql`
    UPDATE wa_conversations SET
      profile_name = COALESCE(${p.profile_name ?? null}, profile_name),
      lang = COALESCE(${p.lang ?? null}, lang),
      etape = COALESCE(${p.etape ?? null}, etape),
      owner = COALESCE(${p.owner ?? null}, owner),
      needs_human = COALESCE(${p.needs_human ?? null}, needs_human),
      order_ref = COALESCE(${p.order_ref ?? null}, order_ref),
      payment_status = COALESCE(${p.payment_status ?? null}, payment_status),
      order_status = COALESCE(${p.order_status ?? null}, order_status),
      unread = COALESCE(${p.unread ?? null}, unread),
      last_msg = COALESCE(${p.last_msg ?? null}, last_msg),
      dernier_msg_magasin_at = COALESCE(${p.dernier_msg_magasin_at ?? null}, dernier_msg_magasin_at),
      statut_relance = COALESCE(${p.statut_relance ?? null}, statut_relance),
      updated_at = now()
    WHERE wa_id = ${p.wa_id}`;
}

export async function setOwner(waId: string, owner: ConversationOwner): Promise<void> {
  const sql = getSql();
  if (!sql) return;
  await ensureSchema(sql);
  await sql`
    UPDATE wa_conversations SET owner = ${owner}, unread = false, updated_at = now()
    WHERE wa_id = ${waId}`;
}

export async function setOrderStatus(
  waId: string,
  statut: "paiement_recu" | "prepare" | "expedie" | "livre",
): Promise<void> {
  const sql = getSql();
  if (!sql) return;
  await ensureSchema(sql);
  await sql`
    UPDATE wa_conversations
    SET order_status = ${statut},
        payment_status = ${statut === "paiement_recu" ? "recu" : sql`payment_status`},
        owner = CASE WHEN owner = 'ia' THEN 'conseiller' ELSE owner END,
        updated_at = now()
    WHERE wa_id = ${waId}`;
}

export async function markRead(waId: string): Promise<void> {
  const sql = getSql();
  if (!sql) return;
  await ensureSchema(sql);
  await sql`UPDATE wa_conversations SET unread = false WHERE wa_id = ${waId}`;
}
