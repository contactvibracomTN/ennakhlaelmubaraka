import type { CommerceProvider } from "@/types/commerce";
import type { OrderDraft, OrderResult, PaymentMethod } from "@/types/checkout";
import type { Locale } from "@/lib/config/locales";
import { staticProductRepository } from "@/lib/data/product-repository";
import { buildWhatsAppUrl } from "@/lib/config/site.config";
import { bankTransferOrderLines } from "@/lib/config/bank";
import { formatMoney, formatOptionalMoney, knownAmount } from "@/types/money";
import {
  FREE_DELIVERY_MADINAH_MIN_INVOICE_SAR,
  businessFacts,
} from "@/config/site";
import { isDateProduct } from "@/types/product";
import { pick } from "@/lib/data/localize";
import {
  dateLineGradeLabel,
  dateLineUnitPrice,
  formatWeightKg,
} from "@/lib/data/weight-price";
import { isFreeDeliveryEligible } from "@/lib/config/promos";

/**
 * Mock CommerceProvider (Blueprint §12) — V1 order flow.
 * NEVER charges anything: it assembles the order and hands it to WhatsApp
 * (plus a future optional webhook). Real providers (Tap/Moyasar/HyperPay)
 * swap in behind the same interface once a merchant account exists.
 */

type OrderLabels = {
  prefix: string;
  subtotal: string;
  priceOnRequest: string;
  deliveryFee: string;
  freeDelivery: string;
  shippingToConfirm: string;
  madinahFee: string;
  outsideFee: string;
  discount: string;
  total: string;
  customer: string;
  phone: string;
  city: string;
  address: string;
  deliveryMode: string;
  payment: string;
  iban: string;
  beneficiary: string;
  notes: string;
  kgUnit: string;
};

const LABELS: Record<Locale, OrderLabels> = {
  ar: {
    // mirrors messages/ar.json whatsapp.orderPrefix
    prefix: "طلب جديد من موقع النخلة المباركة:",
    subtotal: "المجموع الفرعي",
    priceOnRequest: "السعر عند الطلب",
    deliveryFee: "الشحن",
    freeDelivery: "مجاني داخل المدينة المنورة (للفواتير أكثر من {threshold} ريال)",
    shippingToConfirm: "يُؤكَّد في المحادثة",
    madinahFee: "{fee} ريال داخل المدينة المنورة (للفواتير التي لا تتجاوز {threshold} ريال)",
    outsideFee: "من {fee} ريال خارج المدينة المنورة حسب الجهة",
    discount: "الخصم",
    total: "الإجمالي",
    customer: "الاسم",
    phone: "الجوال",
    city: "المدينة",
    address: "العنوان",
    deliveryMode: "طريقة الاستلام",
    payment: "طريقة الدفع",
    iban: "رقم الآيبان",
    beneficiary: "اسم الحساب",
    notes: "ملاحظات",
    kgUnit: "كجم",
  },
  en: {
    // mirrors messages/en.json whatsapp.orderPrefix
    prefix: "New order from Al Nakhlah Al Mubarakah website:",
    subtotal: "Subtotal",
    priceOnRequest: "Price on request",
    deliveryFee: "Shipping",
    freeDelivery: "Free within Madinah (invoices above SAR {threshold})",
    shippingToConfirm: "To be confirmed in conversation",
    madinahFee: "{fee} SAR within Madinah (orders of SAR {threshold} or less)",
    outsideFee: "From {fee} SAR outside Madinah, depending on destination",
    discount: "Discount",
    total: "Total",
    customer: "Name",
    phone: "Phone",
    city: "City",
    address: "Address",
    deliveryMode: "Delivery method",
    payment: "Payment",
    iban: "IBAN",
    beneficiary: "Account name",
    notes: "Notes",
    kgUnit: "kg",
  },
  fr: {
    // mirrors messages/fr.json whatsapp.orderPrefix
    prefix: "Nouvelle commande depuis le site d'Al Nakhlah Al Mubarakah :",
    subtotal: "Sous-total",
    priceOnRequest: "Prix sur demande",
    deliveryFee: "Livraison",
    freeDelivery: "Gratuite à Médine (factures supérieures à {threshold} SAR)",
    shippingToConfirm: "À confirmer dans la conversation",
    madinahFee: "{fee} SAR à Médine (commandes de {threshold} SAR ou moins)",
    outsideFee: "À partir de {fee} SAR hors Médine, selon la destination",
    discount: "Remise",
    total: "Total",
    customer: "Nom",
    phone: "Téléphone",
    city: "Ville",
    address: "Adresse",
    deliveryMode: "Mode de livraison",
    payment: "Paiement",
    iban: "IBAN",
    beneficiary: "Titulaire du compte",
    notes: "Notes",
    kgUnit: "kg",
  },
  tr: {
    // mirrors messages/tr.json whatsapp.orderPrefix
    prefix: "Al Nakhlah Al Mubarakah sitesinden yeni sipariş:",
    subtotal: "Ara toplam",
    priceOnRequest: "Fiyat talep üzerine",
    deliveryFee: "Kargo",
    freeDelivery: "Medine içinde ücretsiz ({threshold} SAR üzeri faturalar)",
    shippingToConfirm: "Sohbette onaylanacak",
    madinahFee: "Medine içinde {fee} SAR ({threshold} SAR ve altı siparişler)",
    outsideFee: "Medine dışında destinasyona göre {fee} SAR'dan başlayan",
    discount: "İndirim",
    total: "Toplam",
    customer: "Ad",
    phone: "Telefon",
    city: "Şehir",
    address: "Adres",
    deliveryMode: "Teslimat şekli",
    payment: "Ödeme",
    iban: "IBAN",
    beneficiary: "Hesap sahibi",
    notes: "Notlar",
    kgUnit: "kg",
  },
  ur: {
    // mirrors messages/ur.json whatsapp.orderPrefix
    prefix: "النخلۃ المبارکہ کی ویب سائٹ سے نیا آرڈر:",
    subtotal: "ذیلی کل",
    priceOnRequest: "قیمت درخواست پر",
    deliveryFee: "شپنگ",
    freeDelivery: "مدینہ میں مفت ({threshold} ریال سے زیادہ کی انوائس)",
    shippingToConfirm: "بات چیت میں تصدیق کی جائے گی",
    madinahFee: "مدینہ کے اندر {fee} ریال ({threshold} ریال یا اس سے کم انوائس)",
    outsideFee: "مدینہ سے باہر منزل کے مطابق {fee} ریال سے",
    discount: "رعایت",
    total: "کل",
    customer: "نام",
    phone: "فون",
    city: "شہر",
    address: "پتہ",
    deliveryMode: "ڈیلیوری کا طریقہ",
    payment: "ادائیگی",
    iban: "IBAN",
    beneficiary: "اکاؤنٹ ہولڈر",
    notes: "نوٹس",
    kgUnit: "kg",
  },
  id: {
    // mirrors messages/id.json whatsapp.orderPrefix
    prefix: "Pesanan baru dari situs Al Nakhlah Al Mubarakah:",
    subtotal: "Subtotal",
    priceOnRequest: "Harga sesuai permintaan",
    deliveryFee: "Pengiriman",
    freeDelivery: "Gratis di Madinah (faktur di atas SAR {threshold})",
    shippingToConfirm: "Dikonfirmasi dalam percakapan",
    madinahFee: "{fee} SAR di Madinah (faktur {threshold} SAR atau kurang)",
    outsideFee: "Mulai {fee} SAR di luar Madinah, tergantung tujuan",
    discount: "Diskon",
    total: "Total",
    customer: "Nama",
    phone: "Telepon",
    city: "Kota",
    address: "Alamat",
    deliveryMode: "Metode pengiriman",
    payment: "Pembayaran",
    iban: "IBAN",
    beneficiary: "Pemilik rekening",
    notes: "Catatan",
    kgUnit: "kg",
  },
  bn: {
    // mirrors messages/bn.json whatsapp.orderPrefix
    prefix: "আল নাখলাহ আল মুবারাকাহ ওয়েবসাইট থেকে নতুন অর্ডার:",
    subtotal: "সাবটোটাল",
    priceOnRequest: "চাহিদা অনুযায়ী দাম",
    deliveryFee: "ডেলিভারি",
    freeDelivery: "মদিনায় বিনামূল্যে ({threshold} SAR-এর বেশি ইনভয়েস)",
    shippingToConfirm: "কথোপকথনে নিশ্চিত করতে হবে",
    madinahFee: "মদিনায় {fee} SAR ({threshold} SAR বা তার কম ইনভয়েস)",
    outsideFee: "মদিনার বাইরে গন্তব্যের উপর নির্ভর করে {fee} SAR থেকে",
    discount: "ছাড়",
    total: "মোট",
    customer: "নাম",
    phone: "ফোন",
    city: "শহর",
    address: "ঠিকানা",
    deliveryMode: "ডেলিভারির পদ্ধতি",
    payment: "পেমেন্ট",
    iban: "IBAN",
    beneficiary: "অ্যাকাউন্ট হোল্ডার",
    notes: "নোট",
    kgUnit: "kg",
  },
  ms: {
    // mirrors messages/ms.json whatsapp.orderPrefix
    prefix: "Pesanan baharu dari laman Al Nakhlah Al Mubarakah:",
    subtotal: "Subjumlah",
    priceOnRequest: "Harga atas permintaan",
    deliveryFee: "Penghantaran",
    freeDelivery: "Percuma di Madinah (invois melebihi SAR {threshold})",
    shippingToConfirm: "Akan disahkan dalam perbualan",
    madinahFee: "{fee} SAR dalam Madinah (invois {threshold} SAR atau kurang)",
    outsideFee: "Dari {fee} SAR di luar Madinah, bergantung pada destinasi",
    discount: "Diskaun",
    total: "Jumlah",
    customer: "Nama",
    phone: "Telefon",
    city: "Bandar",
    address: "Alamat",
    deliveryMode: "Kaedah penghantaran",
    payment: "Pembayaran",
    iban: "IBAN",
    beneficiary: "Pemegang akaun",
    notes: "Nota",
    kgUnit: "kg",
  },
};

/** True when the customer's city designates Madinah / المدينة المنورة. */
function isMadinahCity(city?: string): boolean {
  if (!city) return false;
  return /المدينة|المدينه|medina|madinah/i.test(city.trim());
}

/**
 * Delivery wording is built from the single source of truth in `src/config/site.ts`
 * so a threshold or fee change never leaves a stale number in a WhatsApp message.
 * Outside Madinah the confirmed figure is a floor, never a fixed quote.
 */
function deliveryCopy(locale: Locale, city?: string) {
  const l = LABELS[locale];
  const threshold = new Intl.NumberFormat(locale).format(
    FREE_DELIVERY_MADINAH_MIN_INVOICE_SAR,
  );
  const madinahFee = new Intl.NumberFormat(locale).format(
    businessFacts.delivery.madinahBelowThresholdFeeSar,
  );
  const outsideFee = new Intl.NumberFormat(locale).format(
    businessFacts.delivery.outsideMadinahFromSar,
  );

  const shippingToConfirm = !city
    ? l.shippingToConfirm
    : isMadinahCity(city)
      ? l.madinahFee
          .replace("{fee}", madinahFee)
          .replace("{threshold}", threshold)
      : l.outsideFee.replace("{fee}", outsideFee);

  return {
    freeDelivery: l.freeDelivery.replace("{threshold}", threshold),
    shippingToConfirm,
  };
}

const DELIVERY: Record<Locale, { delivery: string; pickup: string }> = {
  ar: { delivery: "توصيل", pickup: "استلام من المتجر" },
  en: { delivery: "Delivery", pickup: "Store pickup" },
  fr: { delivery: "Livraison", pickup: "Retrait en magasin" },
  tr: { delivery: "Kargo", pickup: "Mağazadan teslim" },
  ur: { delivery: "ڈیلیوری", pickup: "اسٹور سے وصول" },
  id: { delivery: "Dikirim", pickup: "Ambil di toko" },
  bn: { delivery: "ডেলিভারি", pickup: "দোকান থেকে সংগ্রহ" },
  ms: { delivery: "Penghantaran", pickup: "Ambil di kedai" },
};

const PAYMENT: Record<Locale, Record<PaymentMethod, string>> = {
  ar: {
    whatsapp: "واتساب",
    cod: "الدفع عند الاستلام",
    "bank-transfer": "تحويل بنكي",
    online: "دفع إلكتروني",
  },
  en: {
    whatsapp: "WhatsApp",
    cod: "Cash on delivery",
    "bank-transfer": "Bank transfer",
    online: "Online payment",
  },
  fr: {
    whatsapp: "WhatsApp",
    cod: "Paiement à la livraison",
    "bank-transfer": "Virement bancaire",
    online: "Paiement en ligne",
  },
  tr: {
    whatsapp: "WhatsApp",
    cod: "Kapıda ödeme",
    "bank-transfer": "Banka havalesi",
    online: "Online ödeme",
  },
  ur: {
    whatsapp: "واٹس ایپ",
    cod: "ڈیلیوری پر ادائیگی",
    "bank-transfer": "بینک ٹرانسفر",
    online: "آن لائن ادائیگی",
  },
  id: {
    whatsapp: "WhatsApp",
    cod: "Bayar di tempat",
    "bank-transfer": "Transfer bank",
    online: "Pembayaran online",
  },
  bn: {
    whatsapp: "হোয়াটসঅ্যাপ",
    cod: "ডেলিভারিতে নগদ অর্থ",
    "bank-transfer": "ব্যাংক ট্রান্সফার",
    online: "অনলাইন পেমেন্ট",
  },
  ms: {
    whatsapp: "WhatsApp",
    cod: "Bayar semasa penghantaran",
    "bank-transfer": "Pindahan bank",
    online: "Pembayaran dalam talian",
  },
};

export class MockCommerceProvider implements CommerceProvider {
  async getProducts() {
    return staticProductRepository.getAllProducts();
  }

  async getProduct(slug: string) {
    return staticProductRepository.getProductBySlug(slug);
  }

  /** Assemble a human-readable WhatsApp order message (V1 channel). */
  async createOrder(draft: OrderDraft): Promise<OrderResult> {
    const { orderId, items, customer, delivery, payment, totals, locale } =
      draft;
    const l = LABELS[locale];
    const deliveryText = deliveryCopy(locale, customer.city);
    const products = await this.getProducts();
    const byId = new Map(products.map((p) => [p.id, p]));

    const lines = items.map((item) => {
      const product = byId.get(item.productId);
      const name = product ? pick(product.name, locale) : item.productId;
      const weightLabel =
        product && isDateProduct(product) && item.weightKgs != null
          ? formatWeightKg(locale, item.weightKgs, l.kgUnit)
          : "";
      const gradeLabel =
        product && isDateProduct(product) && item.gradeId != null
          ? dateLineGradeLabel(product, item.gradeId, locale)
          : "";
      const unit = knownAmount(
        product && isDateProduct(product)
          ? { amount: dateLineUnitPrice(product, item.weightKgs, item.gradeId), currency: "SAR" }
          : product?.price,
      );
      const shownName = [name, weightLabel, gradeLabel]
        .filter(Boolean)
        .join(" ");
      return `• ${shownName} × ${item.quantity} — ${formatOptionalMoney(
        locale,
        unit === null ? null : unit * item.quantity,
        l.priceOnRequest,
      )}`;
    });

    const deliveryLine = DELIVERY[locale][delivery];
    const rows = [
      `${l.prefix} ${orderId}`,
      "",
      ...lines,
      "",
      `${l.subtotal}: ${formatOptionalMoney(locale, totals.subtotal, l.priceOnRequest)}`,
      /* Livraison gratuite à Médine seulement quand le sous-total est connu et
         dépasse le seuil centralisé ; sinon le tarif est confirmé en conversation. */
      delivery === "delivery"
        ? isFreeDeliveryEligible(totals.subtotal)
          ? `${l.deliveryFee}: ${deliveryText.freeDelivery}`
          : `${l.deliveryFee}: ${deliveryText.shippingToConfirm}`
        : "",
      /* La remise −10 % est retirée au lancement (PO 2026-10) — on n'imprime
         une ligne remise que si un montant y est réellement appliqué. */
      totals.discount > 0
        ? `${l.discount}: ${formatMoney[locale](totals.discount)}`
        : "",
      `${l.total}: ${formatOptionalMoney(locale, totals.total, l.priceOnRequest)}`,
      "",
      `${l.customer}: ${customer.name}`,
      `${l.phone}: ${customer.phone}`,
      customer.city ? `${l.city}: ${customer.city}` : "",
      customer.addressLine && delivery === "delivery"
        ? `${l.address}: ${customer.addressLine}`
        : "",
      `${l.deliveryMode}: ${deliveryLine}`,
      `${l.payment}: ${PAYMENT[locale][payment.method]}`,
      /* Bank lines are only appended when the IBAN actually validated — a
         customer must never receive a transfer instruction with a wrong or
         placeholder account number. */
      payment.method === "bank-transfer"
        ? bankTransferOrderLines({ iban: l.iban, beneficiary: l.beneficiary }).join("\n")
        : "",
      customer.notes ? `${l.notes}: ${customer.notes}` : "",
    ].filter(Boolean);

    const whatsappUrl = buildWhatsAppUrl(rows.join("\n"), locale);

    return {
      ok: true,
      orderId,
      channel: "whatsapp",
      whatsappUrl,
    };
  }
}

export const mockCommerceProvider = new MockCommerceProvider();
