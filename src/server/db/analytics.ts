import { createAdminClient } from "@/lib/supabase/admin";
import type { AnalyticsEvent, AnalyticsEventInsert } from "@/lib/database.types";

export async function resolveOwnerIdFromUsername(username: string) {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id")
    .eq("username", username)
    .single();

  if (error || !data) return null;
  return (data as any).id as string;
}

export async function trackEvent(event: AnalyticsEventInsert) {
  // Use the admin client since anyone can log events regardless of session/Auth state
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("analytics_events")
    .insert(event as any)
    .select()
    .single();

  if (error) throw error;
  return data as AnalyticsEvent;
}

export async function getAnalyticsSummary(options?: { ownerId?: string; username?: string }) {
  const supabase = createAdminClient();

  let ownerId = options?.ownerId;
  if (!ownerId && options?.username) {
    ownerId = (await resolveOwnerIdFromUsername(options.username)) || undefined;
  }

  let query = supabase.from("analytics_events").select("event_type");
  if (ownerId) {
    query = query.eq("owner_id", ownerId);
  }
  const { data: eventsData, error } = await query;

  if (error) throw error;

  const events = (eventsData || []) as any[];

  return {
    totalPageViews: events.filter((e) => e.event_type === "page_view").length,
    totalProjectClicks: events.filter((e) => e.event_type === "project_click").length,
    totalResumeDownloads: events.filter((e) => e.event_type === "resume_download").length,
  };
}

/** Daily page-view counts for the trailing `days` window, oldest first — powers the admin dashboard mini chart. */
export async function getPageViewTrend(ownerId: string, days = 14) {
  const supabase = createAdminClient();
  const since = new Date();
  since.setUTCHours(0, 0, 0, 0);
  since.setUTCDate(since.getUTCDate() - (days - 1));

  const { data, error } = await supabase
    .from("analytics_events")
    .select("created_at")
    .eq("owner_id", ownerId)
    .eq("event_type", "page_view")
    .gte("created_at", since.toISOString());

  if (error) throw error;

  const counts = new Map<string, number>();
  for (let i = 0; i < days; i++) {
    const d = new Date(since);
    d.setUTCDate(d.getUTCDate() + i);
    counts.set(d.toISOString().slice(0, 10), 0);
  }

  for (const row of (data || []) as any[]) {
    const key = String(row.created_at).slice(0, 10);
    if (counts.has(key)) counts.set(key, (counts.get(key) || 0) + 1);
  }

  return Array.from(counts.entries()).map(([date, count]) => ({ date, count }));
}

export type TrafficGranularity = "hour" | "day" | "week" | "month";

function bucketKeyFor(date: Date, granularity: TrafficGranularity): string {
  if (granularity === "hour") return date.toISOString().slice(0, 13); // YYYY-MM-DDTHH
  if (granularity === "day") return date.toISOString().slice(0, 10); // YYYY-MM-DD
  if (granularity === "week") {
    const d = new Date(date);
    const dayOfWeek = (d.getUTCDay() + 6) % 7; // Monday = 0
    d.setUTCDate(d.getUTCDate() - dayOfWeek);
    d.setUTCHours(0, 0, 0, 0);
    return d.toISOString().slice(0, 10);
  }
  return date.toISOString().slice(0, 7); // YYYY-MM
}

function bucketStart(date: Date, granularity: TrafficGranularity): Date {
  const key = bucketKeyFor(date, granularity);
  if (granularity === "hour") return new Date(`${key}:00:00.000Z`);
  if (granularity === "month") return new Date(`${key}-01T00:00:00.000Z`);
  return new Date(`${key}T00:00:00.000Z`);
}

function stepBucket(date: Date, granularity: TrafficGranularity): Date {
  const d = new Date(date);
  if (granularity === "hour") d.setUTCHours(d.getUTCHours() + 1);
  else if (granularity === "day") d.setUTCDate(d.getUTCDate() + 1);
  else if (granularity === "week") d.setUTCDate(d.getUTCDate() + 7);
  else d.setUTCMonth(d.getUTCMonth() + 1);
  return d;
}

/** Bucketed page-view counts between fromISO and toISO — powers the traffic modal's filterable chart. */
export async function getTrafficSeries(ownerId: string, fromISO: string, toISO: string, granularity: TrafficGranularity) {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("analytics_events")
    .select("created_at")
    .eq("owner_id", ownerId)
    .eq("event_type", "page_view")
    .gte("created_at", fromISO)
    .lte("created_at", toISO);

  if (error) throw error;

  const from = new Date(fromISO);
  const to = new Date(toISO);

  const buckets = new Map<string, number>();
  let cursor = bucketStart(from, granularity);
  let safety = 0;
  while (cursor.getTime() <= to.getTime() && safety < 2000) {
    buckets.set(bucketKeyFor(cursor, granularity), 0);
    cursor = stepBucket(cursor, granularity);
    safety++;
  }

  for (const row of (data || []) as any[]) {
    const key = bucketKeyFor(new Date(row.created_at), granularity);
    buckets.set(key, (buckets.get(key) || 0) + 1);
  }

  const series = Array.from(buckets.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([bucket, count]) => ({ bucket, count }));

  const total = series.reduce((sum, b) => sum + b.count, 0);

  return { granularity, series, total };
}

/** ISO timestamp of the owner's earliest recorded page view, or null if none exist — powers the "lifetime" traffic filter. */
export async function getEarliestPageViewDate(ownerId: string): Promise<string | null> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("analytics_events")
    .select("created_at")
    .eq("owner_id", ownerId)
    .eq("event_type", "page_view")
    .order("created_at", { ascending: true })
    .limit(1);

  if (error) throw error;
  return data && data.length > 0 ? (data[0] as any).created_at : null;
}
