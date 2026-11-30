import type { Locale } from "@/lib/config/locales";
import { bankTransfer } from "@/lib/config/bank";

/**
 * Single source of truth for every modifiable business fact.
 *
 * Rules (audit 2026-11-30):
 *  - a value that has NOT been verified by the owner is `null`, never a guess;
 *  - `confirmed: false` means "show the explicit placeholder, not a number";
 *  - nothing here may be duplicated in `src/messages/*.json` or in a component.
 *
 * `src/lib/config/site.config.ts` and `src/lib/config/promos.ts` are now thin
 * compatibility shims so existing imports keep working.
 */
export const siteConfig = {
  brand: {
    nameAr: "النخلة المباركة للتّمور الفاخرة",
    nameEn: "Al Nakhlah Al Mubarakah — Premium Dates",
    shortAr: "النخلة المباركة",
    shortEn: "Al Nakhlah Al Mubarakah",
    // Human-validated signature; the old marketing taglines were never
    // confirmed and must not be reintroduced in copy or share images.
    taglineAr: "طعم الكرم من قلب المدينة المنوّرة",
    taglineEn: "",
  },

  /** WhatsApp number — E.164 without "+" and without spaces. */
  whatsappNumber: "966596101097",

  phoneDisplay: "+966 59 610 1097",

  email: "nakhla.mubaraka26@gmail.com",

  address: {
    ar: "المتجر رقم 49، سوق التمور المركزي، حي الوبرة، المدينة المنورة 42371، المملكة العربية السعودية",
    en: "Shop No. 49, Central Dates Market, Al Wabra, Madinah 42371, Saudi Arabia",
    mapLabelAr: "المتجر رقم 49 — سوق التمور المركزي",
    mapLabelEn: "Shop No. 49 — Central Dates Market",
    mapsUrl:
      "https://maps.app.goo.gl/xfynDv9CtCbm6fHz9",
  },

  socials: {
    facebook: {
      url: "https://www.facebook.com/AlNakhlahAlMubarakahLitoumour",
      labelAr: "فيسبوك",
      labelEn: "Facebook",
    },
    instagram: {
      url: "https://www.instagram.com/nakhla_mubaraka/",
      labelAr: "إنستغرام",
      labelEn: "Instagram",
    },
    tiktok: {
      url: "https://www.tiktok.com/@nakhlamubaraka",
      labelAr: "تيك توك",
      labelEn: "TikTok",
    },
    snapchat: {
      url: "https://snapchat.com/t/i6fjhAmM",
      labelAr: "سناب شات",
      labelEn: "Snapchat",
    },
  },

  siteUrl: "https://ennakhlaelmubaraka.com",

  localeTag: { ar: "ar-SA", en: "en-SA" } as const,

  analytics: {
    ga4Id: "G-PPQCN5D354",
    gtmId: "GTM-P2TBRPKB",
    clarityId: "",
    metaPixelId: "2369842980424778",
    tiktokPixelId: "",
    managedByGtm: true,
    metaPixelDirect: false,
    consentRequired: true,
  },

  orderWebhookUrl: "",

  payments: {
    mode: "demo" as PaymentMode,
    provider: "" as PaymentProvider,
    status: bankTransfer.status,
    iban: bankTransfer.iban,
    beneficiary: bankTransfer.accountName,
    bankName: bankTransfer.bankName,
    accountNumber: bankTransfer.accountNumber,
  },
} as const;

/**
 * Facts that are still missing or only partially confirmed.
 * Display code MUST use `confirmed`/`null` to render an honest placeholder.
 */
export const businessFacts = {
  /**
   * Store opening hours read from the verified Google Maps listing and
   * confirmed by the owner on 2026-11-30.
   */
  hours: {
    confirmed: true,
    value: "6:30 ص – 11:59 م، يوميًا" as string | null,
  },

  /** Delivery: threshold, Madinah fee and Kingdom floor confirmed by the owner (2026-11-30). */
  delivery: {
    confirmed: true,
    madinahFreeThresholdSar: 200,
    /** Fee for a Madinah delivery below the free threshold. */
    madinahBelowThresholdFeeSar: 15,
    /** Floor for deliveries outside Madinah — not a fixed quote. */
    outsideMadinahFromSar: 40,
    feeConfirmed: true,
    outsideMadinahConfirmed: true,
  },

  /** Origin confirmed at farm level; no specific farm or certification is claimed. */
  origin: {
    confirmed: true,
    statementAr: "من مزارع المدينة المنورة أو مناطق أخرى من المملكة العربية السعودية",
    statementEn: "From farms in Madinah or elsewhere in the Kingdom of Saudi Arabia",
    statementFr: "De fermes de Médine ou d’autres régions du Royaume d’Arabie saoudite",
  },

  /**
   * Google Business listing verified through the owner-provided Maps link.
   * The local `testimonials.json` remains empty; these figures are the public
   * Google rating, not invented site testimonials.
   */
  reviews: {
    googleUrl: "https://maps.app.goo.gl/xfynDv9CtCbm6fHz9" as string | null,
    confirmed: true,
    rating: 5 as number | null,
    count: 261 as number | null,
    source: "https://maps.app.goo.gl/xfynDv9CtCbm6fHz9",
    verifiedAt: "2026-11-30",
  },

  /** Marketing numbers: absent from verified sources — keep them hidden. */
  stats: {
    yearsExperience: null as number | null,
    happyClients: null as number | null,
  },

  /**
   * Per-kg price ranges read from the live product sheets on 2026-11-30 and
   * confirmed by the owner. Unit: SAR/kg. Exact grade prices live in
   * `src/lib/data/content/dates.json`; this map is the documented source.
   */
  priceRanges: {
    source: "https://ennakhlaelmubaraka.com/en/dates",
    verifiedAt: "2026-11-30",
    bySlug: {
      ajwa: { min: 25, max: 45 },
      "ajwa-aaliya": { min: 25, max: 50 },
      safawi: { min: 20, max: 35 },
      sukkari: { min: 17, max: 50 },
      sagai: { min: 30, max: 40 },
      anbara: { min: 30, max: 45 },
      medjool: { min: 25, max: 45 },
      mabroom: { min: 30, max: 35 },
    },
  },
} as const;

/** Commercial rules — validated by the PO (2026-09/10). */
export const FREE_DELIVERY_MADINAH_MIN_INVOICE_SAR =
  businessFacts.delivery.madinahFreeThresholdSar;

/**
 * True when the cart subtotal qualifies for free Madinah delivery.
 * `null` means at least one line has no confirmed price, so no promise can be
 * made about the delivery fee.
 */
export function isFreeDeliveryEligible(subtotal: number | null): boolean {
  return subtotal !== null && subtotal > FREE_DELIVERY_MADINAH_MIN_INVOICE_SAR;
}

/** Bulk-discount rule — REMOVED at launch by PO decision. */
export const BULK_DATE_DISCOUNT = {
  enabled: false,
  thresholdKg: 7,
  rate: 0.1,
} as const;

/** Payment modes — `demo` until a merchant account exists. */
export type PaymentMode = "demo" | "live";
/** Integrable hosted-payment providers. */
export type PaymentProvider = "" | "hyperpay" | "tap" | "moyasar" | "stripe";

/** Site-wide configuration type (for consumers that need the whole object). */
export type SiteConfig = typeof siteConfig;

/** WhatsApp deep link root. */
export const WHATSAPP_BASE_URL = `https://wa.me/${siteConfig.whatsappNumber}`;

/** True when a production site URL is configured (drives sitemap/indexing). */
export const hasSiteUrl = siteConfig.siteUrl.length > 0;

export function buildWhatsAppUrl(
  message: string,
  locale: Locale = "ar",
  /** Optional channel marker, only passed by consent-aware client callers. */
  source?: string,
): string {
  const params = new URLSearchParams({ text: message });
  if (source) params.set("src", source);
  const lang = locale === "en" ? "?lang=en&" : "?";
  return `${WHATSAPP_BASE_URL}${lang}${params.toString()}`;
}

export function getBrandName(locale: Locale): string {
  return locale === "ar" ? siteConfig.brand.nameAr : siteConfig.brand.nameEn;
}

export function getTagline(locale: Locale): string {
  return locale === "ar"
    ? siteConfig.brand.taglineAr
    : siteConfig.brand.taglineEn;
}

export function getAddress(locale: Locale): string {
  return locale === "ar" ? siteConfig.address.ar : siteConfig.address.en;
}
