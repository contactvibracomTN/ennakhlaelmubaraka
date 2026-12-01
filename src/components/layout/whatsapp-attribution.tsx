"use client";

import { useEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import {
  getConsentSnapshot,
  getServerConsentSnapshot,
  subscribeConsent,
} from "@/lib/consent";
import {
  WHATSAPP_SITE_SOURCE,
  withWhatsAppAttribution,
  withoutWhatsAppAttribution,
} from "@/lib/attribution";

const WA_ME_LINKS = 'a[href^="https://wa.me/"]';

/**
 * Decorates existing WhatsApp links with a source marker once — and only once —
 * the visitor has accepted audience measurement. Rendering stays server-side
 * and unchanged; this component just keeps the client-side anchors in sync
 * with the consent choice. Withdrawing consent removes the marker again.
 */
export function WhatsAppAttribution() {
  const pathname = usePathname();
  const choice = useSyncExternalStore(
    subscribeConsent,
    getConsentSnapshot,
    getServerConsentSnapshot,
  );

  useEffect(() => {
    const allowed = choice === "accepted";
    document.querySelectorAll<HTMLAnchorElement>(WA_ME_LINKS).forEach((link) => {
      const current = link.getAttribute("href");
      if (!current) return;
      const next = allowed
        ? withWhatsAppAttribution(current, WHATSAPP_SITE_SOURCE)
        : withoutWhatsAppAttribution(current);
      if (next !== current) link.setAttribute("href", next);
    });
  }, [choice, pathname]);

  return null;
}
