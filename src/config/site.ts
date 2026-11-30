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
      "https://www.google.com/maps/place/%D8%A7%D9%84%D9%86%D8%AE%D9%84%D8%A9+%D8%A7%D9%84%D9%85%D8%A8%D8%A7%D8%B1%D9%83%D8%A9%E2%80%AD/@24.4621403,39.5837771,17z/data=!3m1!4b1!4m6!3m5!1s0x15bdbf005bd1b483:0x3c31db3f9c91aeb7!8m2!3d24.4621403!4d39.5837771!16s%2Fg%2F11x8k104lw?hl=ar&entry=ttu",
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
  /** Store opening hours — never published until the owner confirms them. */
  hours: {
    confirmed: false,
    value: null as string | null,
  },

  /** Delivery within Madinah: threshold validated by the owner (PO 2026-09/10). */
  delivery: {
    confirmed: true,
    madinahFreeThresholdSar: 200,
    /** No verified fee below the threshold: quoted in conversation only. */
    feeConfirmed: false,
    outsideMadinahConfirmed: false,
  },

  /** Public reviews: no verified Google Business profile link yet. */
  reviews: {
    googleUrl: null as string | null,
    confirmed: false,
  },

  /** Marketing numbers: absent from verified sources — keep them hidden. */
  stats: {
    yearsExperience: null as number | null,
    happyClients: null as number | null,
  },

  /** Price ranges quoted in copy: not confirmed, so copy must not print them. */
  priceRanges: {
    ajwaPerKgSar: null as { min: number; max: number } | null,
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
