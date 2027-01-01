import { createClient } from "@supabase/supabase-js";
import { getSiteUrl } from "@/lib/constants/site";

const BASE_URL = getSiteUrl();

const STATIC_ROUTES = [
  { path: "", changeFrequency: "daily", priority: 1.0 },
  { path: "/marketplace", changeFrequency: "daily", priority: 0.9 },
  { path: "/accommodation", changeFrequency: "daily", priority: 0.9 },
  { path: "/jobs", changeFrequency: "daily", priority: 0.85 },
  { path: "/events", changeFrequency: "daily", priority: 0.85 },
  { path: "/dating", changeFrequency: "weekly", priority: 0.8 },
  { path: "/communities", changeFrequency: "weekly", priority: 0.8 },
  { path: "/services", changeFrequency: "weekly", priority: 0.8 },
  { path: "/opportunities", changeFrequency: "weekly", priority: 0.8 },
  { path: "/bloggers", changeFrequency: "weekly", priority: 0.75 },
  { path: "/lost-and-found", changeFrequency: "daily", priority: 0.75 },
  { path: "/food-and-businesses", changeFrequency: "weekly", priority: 0.75 },
  { path: "/people", changeFrequency: "weekly", priority: 0.7 },
  { path: "/advertise", changeFrequency: "monthly", priority: 0.7 },
  { path: "/about", changeFrequency: "monthly", priority: 0.7 },
  { path: "/search", changeFrequency: "weekly", priority: 0.65 },
  { path: "/safety", changeFrequency: "monthly", priority: 0.6 },
  { path: "/help", changeFrequency: "monthly", priority: 0.6 },
  { path: "/privacy", changeFrequency: "monthly", priority: 0.5 },
  { path: "/terms", changeFrequency: "monthly", priority: 0.5 },
];

async function fetchSlugs(supabase, table, prefix, statusFilter = "published") {
  try {
    let query = supabase
      .from(table)
      .select("slug, updated_at, created_at")
      .not("slug", "is", null)
      .order("created_at", { ascending: false })
      .limit(150);

    if (statusFilter) {
      query = query.eq("status", statusFilter);
    }

    const { data, error } = await query;
    if (error || !Array.isArray(data)) return [];
    return data
      .filter((row) => row?.slug)
      .map((row) => ({
        url: `${BASE_URL}${prefix}/${encodeURIComponent(row.slug)}`,
        lastModified: new Date(row.updated_at || row.created_at || Date.now()),
        changeFrequency: "weekly",
        priority: 0.7,
      }));
  } catch {
    return [];
  }
}

export default async function sitemap() {
  const now = new Date();
  const entries = STATIC_ROUTES.map((route) => ({
    url: `${BASE_URL}${route.path}`,
    lastModified: now,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return entries;

  try {
    const supabase = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const dynamicGroups = await Promise.all([
      fetchSlugs(supabase, "marketplace_listings", "/marketplace", "published"),
      fetchSlugs(supabase, "accommodations", "/accommodation", "published"),
      fetchSlugs(supabase, "jobs", "/jobs", "published"),
      fetchSlugs(supabase, "events", "/events", "published"),
      fetchSlugs(supabase, "services", "/services", "published"),
      fetchSlugs(supabase, "blog_articles", "/bloggers/articles", "published"),
      fetchSlugs(supabase, "communities", "/communities", null),
      fetchSlugs(supabase, "businesses", "/food-and-businesses", "published"),
    ]);

    for (const group of dynamicGroups) {
      entries.push(...group);
    }
  } catch {
    // Fallback cleanly to static routes if database is temporarily unreachable
  }

  return entries;
}
