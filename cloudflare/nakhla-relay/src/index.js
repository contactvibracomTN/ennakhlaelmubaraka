// Relais Meta ⇄ n8n (Nakhla) — Cloudflare Worker
//
// Rôle :
//   1. Reçoit le webhook Meta (GET vérification + POST messages).
//   2. Vérifie la signature X-Hub-Signature-256 si APP_SECRET est configuré.
//   3. Transfère à n8n (PC local via ngrok) avec l'en-tête X-Nakhla-Secret.
//   4. Si n8n injoignable (PC éteint) : met le message en file KV et répond
//      200 à Meta (sinon Meta réessaie puis abandonne définitivement).
//   5. Cron chaque minute : rejoue la file dans l'ordre dès que n8n répond.

const QUEUE_PREFIX = "q:";
const QUEUE_TTL_SECONDS = 7 * 24 * 3600; // 7 jours
const FORWARD_TIMEOUT_MS = 5000;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Vérification Meta (hub.challenge)
    if (url.pathname === "/webhook/whatsapp-nakhla" && request.method === "GET") {
      const mode = url.searchParams.get("hub.mode");
      const token = url.searchParams.get("hub.verify_token");
      const challenge = url.searchParams.get("hub.challenge");
      if (mode === "subscribe" && challenge && token === env.VERIFY_TOKEN) {
        return new Response(challenge, {
          status: 200,
          headers: { "content-type": "text/plain; charset=utf-8" },
        });
      }
      return new Response("Forbidden", { status: 403 });
    }

    // Messages entrants
    if (url.pathname === "/webhook/whatsapp-nakhla" && request.method === "POST") {
      const raw = await request.text();

      if (env.APP_SECRET) {
        const sig = request.headers.get("x-hub-signature-256") || "";
        const valid = await verifySignature(sig, raw, env.APP_SECRET);
        if (!valid) return new Response("Invalid signature", { status: 401 });
      }

      const result = await forward(env, raw);
      if (result.ok) return json({ status: "forwarded" });
      if (!env.NAKHLA_QUEUE) return json({ status: "error", detail: "no queue binding" }, 500);

      await enqueue(env, raw);
      return json({ status: "queued" });
    }

    // Rejeu manuel protégé (diagnostic / après démarrage du PC)
    if (url.pathname === "/relay/drain" && request.method === "POST") {
      if (request.headers.get("x-nakhla-secret") !== env.WA_SECRET) {
        return new Response("Forbidden", { status: 403 });
      }
      const drained = await drain(env);
      return json({ status: "ok", drained });
    }

    // État de la file (protégé)
    if (url.pathname === "/relay/status" && request.method === "GET") {
      if (url.searchParams.get("secret") !== env.WA_SECRET) {
        return new Response("Forbidden", { status: 403 });
      }
      const list = await env.NAKHLA_QUEUE.list({ prefix: QUEUE_PREFIX, limit: 1 });
      return json({ queued: list.keys.length > 0, next_key: list.keys[0]?.name ?? null });
    }

    return new Response("Not found", { status: 404 });
  },

  async scheduled(_event, env) {
    await drain(env);
  },
};

async function forward(env, body) {
  if (!env.N8N_URL) return { ok: false, status: 0, error: "N8N_URL absent" };
  try {
    const res = await fetch(env.N8N_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "X-Nakhla-Secret": env.WA_SECRET || "",
        "ngrok-skip-browser-warning": "1",
      },
      body,
      signal: AbortSignal.timeout(FORWARD_TIMEOUT_MS),
    });
    return { ok: res.ok, status: res.status };
  } catch (e) {
    return { ok: false, status: 0, error: String(e) };
  }
}

async function enqueue(env, raw) {
  const key = `${QUEUE_PREFIX}${String(Date.now()).padStart(13, "0")}:${crypto.randomUUID()}`;
  await env.NAKHLA_QUEUE.put(key, raw, { expirationTtl: QUEUE_TTL_SECONDS });
}

// Rejoue la file dans l'ordre (limite KV : 100 clés par list, 1 000 écritures/jour).
async function drain(env, max = 50) {
  if (!env.NAKHLA_QUEUE) return 0;
  let drained = 0;
  const list = await env.NAKHLA_QUEUE.list({ prefix: QUEUE_PREFIX, limit: Math.min(max, 100) });
  for (const key of list.keys) {
    const body = await env.NAKHLA_QUEUE.get(key.name);
    if (body === null) {
      await env.NAKHLA_QUEUE.delete(key.name);
      continue;
    }
    const result = await forward(env, body);
    if (!result.ok) break; // n8n toujours éteint : on garde l'ordre
    await env.NAKHLA_QUEUE.delete(key.name);
    drained++;
  }
  return drained;
}

async function verifySignature(header, body, secret) {
  const m = /^sha256=([0-9a-f]{64})$/i.exec(header || "");
  if (!m) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  const hex = [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
  if (hex.length !== m[1].length) return false;
  let diff = 0;
  for (let i = 0; i < hex.length; i++) diff |= hex.charCodeAt(i) ^ m[1].charCodeAt(i);
  return diff === 0;
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}
