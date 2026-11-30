import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "./i18n/routing";
import { blogPosts } from "./lib/data/datasets/blog";
import { isPublicContent } from "./lib/data/publication";

/**
 * Proxy (Next.js 16 — replaces `middleware`).
 * - Redirects `/` and non-localized paths to the best locale (`/ar` by default,
 *   respecting the `Accept-Language` header when available).
 * - Keeps `/api/*`, static assets and metadata routes out of locale handling.
 * - Sends URLs of unpublished posts back to the blog with an explicit 301,
 *   so a draft that was once crawlable never ends on a dead 404.
 */
const intlMiddleware = createMiddleware(routing);

const isLocale = (value: string): boolean =>
  (routing.locales as readonly string[]).includes(value);

function unpublishedBlogRedirect(pathname: string): string | null {
  const match = pathname.match(/^\/([^/]+)\/blog\/([^/]+)\/?$/);
  if (!match || !isLocale(match[1])) return null;

  const [, locale, slug] = match;
  const post = blogPosts.find((item) => item.slug === slug);
  return post && !isPublicContent(post) ? `/${locale}/blog` : null;
}

export default function proxy(request: NextRequest) {
  const destination = unpublishedBlogRedirect(request.nextUrl.pathname);
  if (destination) {
    return NextResponse.redirect(new URL(destination, request.url), 301);
  }

  return intlMiddleware(request);
}

export const config = {
  // `admin` is excluded on purpose: the /admin panel lives OUTSIDE the
  // locale-prefixed site (French-only tool, never localized/indexed).
  matcher: "/((?!api|admin|_next|_vercel|.*\\..*).*)",
};
