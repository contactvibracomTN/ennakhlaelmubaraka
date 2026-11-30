import { siteConfig } from "@/config/site";

/**
 * Serialize structured data for an inline `<script type="application/ld+json">`.
 *
 * `dangerouslySetInnerHTML` does not escape its content. Editorial strings
 * (product descriptions, FAQ answers, testimonials) come from content files,
 * so `<`, `>` and `&` must be encoded before they reach the DOM — otherwise a
 * crafted `</script>` can break out of the element. U+2028/U+2029 are encoded
 * as well because older JavaScript parsers treat them as line terminators.
 */
export function jsonLd(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

/**
 * Breadcrumb trail for a localized detail page. Absolute URLs are built from
 * the single configured production domain, never from a request host.
 */
export function breadcrumbJsonLd(
  trail: Array<{ name: string; path: string }>,
) {
  const base = siteConfig.siteUrl.replace(/\/$/, "");
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: `${base}${item.path}`,
    })),
  };
}
