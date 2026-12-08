"use server";

import { createClient } from "@/lib/supabase/server";
import { getTrafficSeries, getEarliestPageViewDate, type TrafficGranularity } from "@/server/db/analytics";
import type { TrafficPreset } from "@/lib/traffic-range";

function resolveGranularity(preset: TrafficPreset, fromMs: number, toMs: number): TrafficGranularity {
  if (preset === "24h") return "hour";
  if (preset === "7d" || preset === "30d") return "day";
  if (preset === "3m" || preset === "6m") return "week";
  if (preset === "1y" || preset === "lifetime") return "month";
  // custom — pick granularity by span
  const days = (toMs - fromMs) / 86400000;
  if (days <= 2) return "hour";
  if (days <= 60) return "day";
  if (days <= 400) return "week";
  return "month";
}

export async function getTrafficDataAction(input: { preset: TrafficPreset; customFrom?: string; customTo?: string }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");
  const ownerId = user.id;

  const now = new Date();
  let from: Date;
  let to: Date = now;

  switch (input.preset) {
    case "24h":
      from = new Date(now.getTime() - 24 * 3600 * 1000);
      break;
    case "7d":
      from = new Date(now.getTime() - 7 * 86400000);
      break;
    case "30d":
      from = new Date(now.getTime() - 30 * 86400000);
      break;
    case "3m":
      from = new Date(now);
      from.setUTCMonth(from.getUTCMonth() - 3);
      break;
    case "6m":
      from = new Date(now);
      from.setUTCMonth(from.getUTCMonth() - 6);
      break;
    case "1y":
      from = new Date(now);
      from.setUTCFullYear(from.getUTCFullYear() - 1);
      break;
    case "lifetime": {
      const earliest = await getEarliestPageViewDate(ownerId);
      from = earliest ? new Date(earliest) : new Date(now.getTime() - 30 * 86400000);
      break;
    }
    case "custom": {
      if (!input.customFrom || !input.customTo) throw new Error("Custom range requires both a start and end date.");
      from = new Date(input.customFrom);
      to = new Date(input.customTo);
      if (isNaN(from.getTime()) || isNaN(to.getTime())) throw new Error("Invalid custom date range.");
      if (from.getTime() > to.getTime()) throw new Error("Start date must be before end date.");
      if (to.getTime() > now.getTime()) to = now;
      break;
    }
    default:
      from = new Date(now.getTime() - 7 * 86400000);
  }

  const granularity = resolveGranularity(input.preset, from.getTime(), to.getTime());
  const result = await getTrafficSeries(ownerId, from.toISOString(), to.toISOString(), granularity);
  return { ...result, from: from.toISOString(), to: to.toISOString() };
}
