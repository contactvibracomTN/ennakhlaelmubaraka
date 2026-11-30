import type { BlogPost, BlogRepository } from "@/types/blog";
import { blogPosts } from "@/lib/data/datasets/blog";
import { isPublicContent } from "@/lib/data/publication";

/**
 * Static BlogRepository (Plan §5 step 1) — reads the typed blog dataset
 * (newest first). Only validated, non-future posts are exposed publicly;
 * drafts stay in the JSON store for the admin panel.
 */
const publicPosts = blogPosts.filter((post) => isPublicContent(post));

const bySlug = new Map(publicPosts.map((post) => [post.slug, post]));

export class StaticBlogRepository implements BlogRepository {
  async getPosts(): Promise<BlogPost[]> {
    return [...publicPosts].sort((a, b) => b.date.localeCompare(a.date));
  }

  async getPost(slug: string): Promise<BlogPost | null> {
    return bySlug.get(slug) ?? null;
  }
}

/** Shared singleton for the app. */
export const staticBlogRepository = new StaticBlogRepository();