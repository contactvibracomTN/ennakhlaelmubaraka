"use client";

import { useSyncExternalStore } from "react";
import {
  getConsentSnapshot,
  getServerConsentSnapshot,
  subscribeConsent,
} from "@/lib/consent";
import { WHATSAPP_SITE_SOURCE } from "@/lib/attribution";

/**
 * React version of the consent check, for links whose href is recomputed on
 * the client (e.g. after choosing a weight). Server render returns `undefined`
 * so hydration never depends on a browser-only value.
 */
export function useConsentedWhatsAppSource(): string | undefined {
  const choice = useSyncExternalStore(
    subscribeConsent,
    getConsentSnapshot,
    getServerConsentSnapshot,
  );
  return choice === "accepted" ? WHATSAPP_SITE_SOURCE : undefined;
}
