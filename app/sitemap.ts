import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/site";

/**
 * The pages worth indexing, on the canonical host.
 *
 * Sign-in, sign-up, the dashboard and individual reports are deliberately absent:
 * they are not pages a search result should land on.
 */
const ROUTES: { path: string; priority: number; changeFrequency: "daily" | "weekly" | "monthly" }[] = [
  { path: "/", priority: 1, changeFrequency: "weekly" },
  { path: "/pricing", priority: 0.8, changeFrequency: "weekly" },
  { path: "/checks", priority: 0.9, changeFrequency: "monthly" },
  { path: "/website-audit-checklist", priority: 0.9, changeFrequency: "monthly" },
  { path: "/ai-visibility", priority: 0.8, changeFrequency: "monthly" },
  { path: "/how-to-audit-a-website", priority: 0.9, changeFrequency: "monthly" },
  { path: "/website-audit-report-example", priority: 0.8, changeFrequency: "monthly" },
  { path: "/website-audit-for-small-business", priority: 0.8, changeFrequency: "monthly" },
  { path: "/website-audit-for-freelancers-and-agencies", priority: 0.8, changeFrequency: "monthly" },
  { path: "/check/duplicate-page-titles", priority: 0.7, changeFrequency: "monthly" },
  { path: "/check/security-headers", priority: 0.7, changeFrequency: "monthly" },
  { path: "/check/missing-meta-description", priority: 0.7, changeFrequency: "monthly" },
  { path: "/check/llms-txt", priority: 0.7, changeFrequency: "monthly" },
  { path: "/check/slow-lcp", priority: 0.7, changeFrequency: "monthly" },
  { path: "/krillo-vs-screaming-frog", priority: 0.7, changeFrequency: "monthly" },
  { path: "/our-own-audit", priority: 0.8, changeFrequency: "monthly" },
  { path: "/sample", priority: 0.7, changeFrequency: "monthly" },
  { path: "/docs", priority: 0.7, changeFrequency: "monthly" },
  { path: "/contact", priority: 0.5, changeFrequency: "monthly" },
  { path: "/legal/privacy", priority: 0.2, changeFrequency: "monthly" },
  { path: "/legal/terms", priority: 0.2, changeFrequency: "monthly" },
  { path: "/legal/refund", priority: 0.2, changeFrequency: "monthly" },
];

export default function sitemap(): MetadataRoute.Sitemap {
  // A fixed build-time date. Stamping every request with "now" tells Google the
  // page changed every time it looks, which is a lie it learns to ignore.
  const lastModified = new Date();

  return ROUTES.map((route) => ({
    url: absoluteUrl(route.path),
    lastModified,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));
}
