/**
 * Shared publication gate for admin-edited content.
 *
 * Draft/demo items stay in the JSON store (and therefore in the admin panel),
 * but they must never appear in a public listing, a generated page, metadata,
 * or the sitemap. Future-dated items are treated as drafts: an unpublished
 * date is not a promise to the visitor.
 */
export interface Publishable {
  contentStatus: string;
  date?: string;
}

/**
 * True only when the owner has validated the item and its date is not in the
 * future. `validated` is kept as an alias of `published` for existing content.
 */
export function isPublicContent(
  item: Publishable,
  now: Date = new Date(),
): boolean {
  if (item.contentStatus !== "published" && item.contentStatus !== "validated") {
    return false;
  }

  if (!item.date) return true;

  const publishedAt = Date.parse(item.date);
  return !Number.isFinite(publishedAt) || publishedAt <= now.getTime();
}

/** Demo/draft products are visible as concepts but never sold as ready stock. */
export function isPreparation(item: { contentStatus: string }): boolean {
  return item.contentStatus === "demo" || item.contentStatus === "draft";
}
