"use client";

import React, { useEffect, useState } from "react";
import { getTrafficDataAction } from "@/server/actions/analytics";
import { TRAFFIC_PRESETS, type TrafficPreset } from "@/lib/traffic-range";

type TrendPoint = { date: string; count: number };
type SeriesPoint = { bucket: string; count: number };
type TrafficData = { granularity: string; series: SeriesPoint[]; total: number };

const CHART_WIDTH_GUESS = 740;
const MIN_BAR_WIDTH = 4;
const MAX_BAR_WIDTH = 24;
const BAR_GAP = 6;

function barWidthFor(count: number) {
  if (count <= 0) return MAX_BAR_WIDTH;
  const raw = CHART_WIDTH_GUESS / count - BAR_GAP;
  return Math.max(MIN_BAR_WIDTH, Math.min(MAX_BAR_WIDTH, raw));
}

function formatBucketLabel(bucket: string, granularity: string) {
  if (granularity === "hour") return new Date(`${bucket}:00:00Z`).toLocaleTimeString(undefined, { hour: "numeric" });
  if (granularity === "month") return new Date(`${bucket}-01T00:00:00Z`).toLocaleDateString(undefined, { month: "short", year: "2-digit" });
  return new Date(`${bucket}T00:00:00Z`).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function formatAxisValue(n: number) {
  if (n >= 1000) return `${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}K`;
  return String(Math.round(n));
}

export function TrafficPanel({ initialTrend }: { initialTrend: TrendPoint[] }) {
  const [modalOpen, setModalOpen] = useState(false);
  const maxTrend = Math.max(...initialTrend.map((t) => t.count), 1);

  return (
    <>
      <button
        type="button"
        onClick={() => setModalOpen(true)}
        className="w-full text-left relative rounded-2xl border bg-theme-bg/60 border-theme-border p-5 shadow-xl hover:border-theme-accent-teal/30 transition-all duration-300 cursor-pointer group"
      >
        <span className="absolute top-2 left-2 w-1.5 h-1.5 border-t border-l border-theme-border/20" />
        <div className="flex justify-between items-center border-b border-theme-border pb-2 mb-3">
          <h3 className="text-[9px] font-mono uppercase tracking-wider text-theme-neutral-300 group-hover:text-theme-accent-teal transition-colors font-bold">TRAFFIC // 14D</h3>
          <span className="text-[8px] font-mono text-theme-neutral-300 group-hover:text-theme-accent-teal transition-colors">EXPAND →</span>
        </div>
        {initialTrend.length > 0 ? (
          <div className="flex items-end justify-center gap-1 h-16">
            {initialTrend.map((t) => {
              const heightPct = Math.max((t.count / maxTrend) * 100, t.count > 0 ? 8 : 2);
              return (
                <div
                  key={t.date}
                  className="rounded-t-[3px] bg-gradient-to-t from-theme-accent-teal to-theme-accent-blue opacity-50 group-hover:opacity-80 transition-all duration-300"
                  style={{ height: `${heightPct}%`, width: "8px" }}
                />
              );
            })}
          </div>
        ) : (
          <div className="h-16 flex items-center justify-center text-[10px] font-mono text-theme-neutral-300">[NO_DATA_YET]</div>
        )}
      </button>

      {modalOpen && <TrafficModal onClose={() => setModalOpen(false)} />}
    </>
  );
}

function TrafficModal({ onClose }: { onClose: () => void }) {
  const [preset, setPreset] = useState<TrafficPreset>("30d");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [data, setData] = useState<TrafficData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = async (p: TrafficPreset, from?: string, to?: string) => {
    setLoading(true);
    setError(null);
    try {
      const result = await getTrafficDataAction({ preset: p, customFrom: from, customTo: to });
      setData(result);
    } catch (err: any) {
      setError(err.message || "Failed to load traffic data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (preset !== "custom") fetchData(preset);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  const handleApplyCustom = () => {
    if (!customFrom || !customTo) return;
    fetchData("custom", customFrom, customTo);
  };

  const series = data?.series || [];
  const maxCount = Math.max(...series.map((s) => s.count), 1);
  const barWidth = barWidthFor(series.length);
  const labelEvery = series.length > 0 ? Math.max(1, Math.ceil(series.length / 10)) : 1;
  const gridValues = [maxCount, Math.round(maxCount / 2), 0];

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-4xl max-h-[85vh] overflow-y-auto rounded-2xl border border-theme-border bg-theme-bg shadow-2xl p-6">
        {/* Header row: title + range dropdown + close, all in one line */}
        <div className="flex justify-between items-center gap-4 border-b border-theme-border pb-4 mb-5">
          <div className="min-w-0">
            <div className="inline-block text-[9px] text-theme-accent-teal font-mono tracking-[0.25em] uppercase mb-1 bg-theme-accent-teal/10 border border-theme-accent-teal/20 px-2.5 py-0.5 rounded">
              SYS_TELEMETRY // TRAFFIC
            </div>
            <h2 className="text-2xl font-black tracking-tight text-gradient truncate">Portfolio Traffic</h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <select
              value={preset}
              onChange={(e) => setPreset(e.target.value as TrafficPreset)}
              className="h-9 rounded-lg border border-theme-border bg-theme-input-bg px-3 text-[10px] font-mono font-bold uppercase tracking-widest text-theme-neutral-200 cursor-pointer focus:outline-none focus:border-theme-accent-teal/40 transition-colors"
            >
              {TRAFFIC_PRESETS.map((p) => (
                <option key={p.value} value={p.value}>{p.label}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="shrink-0 w-9 h-9 flex items-center justify-center rounded-lg border border-theme-border hover:border-theme-error/40 hover:text-theme-error text-theme-neutral-300 transition-colors cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>

        {preset === "custom" && (
          <div className="flex flex-wrap items-end gap-3 mb-5 p-4 rounded-xl border border-theme-border bg-theme-input-bg/40">
            <div>
              <label className="block text-[9px] font-mono uppercase tracking-widest text-theme-neutral-300 mb-1">FROM</label>
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="h-9 rounded-lg border border-theme-border bg-theme-input-bg px-3 text-xs text-theme-text font-mono"
              />
            </div>
            <div>
              <label className="block text-[9px] font-mono uppercase tracking-widest text-theme-neutral-300 mb-1">TO</label>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="h-9 rounded-lg border border-theme-border bg-theme-input-bg px-3 text-xs text-theme-text font-mono"
              />
            </div>
            <button
              type="button"
              onClick={handleApplyCustom}
              disabled={!customFrom || !customTo}
              className="h-9 px-4 rounded-lg bg-theme-accent-teal/10 border border-theme-accent-teal/30 text-theme-accent-teal text-[10px] font-mono uppercase tracking-widest hover:bg-theme-accent-teal/20 transition-colors disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              APPLY
            </button>
          </div>
        )}

        <div className="flex items-center justify-between mb-4">
          <span className="text-[10px] font-mono uppercase tracking-widest text-theme-neutral-300">TOTAL_PAGE_VIEWS</span>
          <span className="text-2xl font-black font-mono text-theme-accent-teal">{data ? data.total : "···"}</span>
        </div>

        <div className="rounded-xl border border-theme-border bg-theme-input-bg/30 p-4">
          {error ? (
            <div className="h-64 flex items-center justify-center text-xs font-mono text-theme-error text-center px-6">{error}</div>
          ) : series.length > 0 ? (
            <div className={`transition-opacity duration-200 ${loading ? "opacity-40" : "opacity-100"}`}>
              {/* Plot area: bars + reference gridlines, fixed height */}
              <div className="relative h-48">
                {gridValues.map((v, i) => (
                  <div key={i} className="absolute left-8 right-0 border-t border-theme-border/15 flex items-center" style={{ bottom: `${(i === 0 ? 100 : i === 1 ? 50 : 0)}%` }}>
                    <span className="absolute -left-8 -translate-y-1/2 text-[8px] font-mono text-theme-neutral-300 w-7 text-right pr-1">{formatAxisValue(v)}</span>
                  </div>
                ))}
                <div className="absolute inset-0 left-8 flex items-end justify-start gap-1.5 overflow-x-auto">
                  {series.map((s) => {
                    const heightPct = Math.max((s.count / maxCount) * 100, s.count > 0 ? 3 : 0);
                    return (
                      <div
                        key={s.bucket}
                        className="group relative h-full flex flex-col items-center justify-end shrink-0"
                        style={{ width: `${barWidth}px` }}
                        tabIndex={0}
                      >
                        <span className="pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-theme-bg border border-theme-border px-1.5 py-0.5 text-[8px] font-mono text-theme-neutral-200 opacity-0 group-hover:opacity-100 group-focus:opacity-100 transition-opacity z-10">
                          {formatBucketLabel(s.bucket, data!.granularity)}: {s.count}
                        </span>
                        <div
                          className="w-full rounded-t-[4px] bg-gradient-to-t from-theme-accent-teal to-theme-accent-blue opacity-70 group-hover:opacity-100 transition-all duration-200"
                          style={{ height: `${heightPct}%` }}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
              {/* Label band: separate row so it never competes with the plot for height */}
              <div className="flex items-start justify-start gap-1.5 pl-8 mt-2">
                {series.map((s, idx) => (
                  <div key={s.bucket} className="shrink-0 text-center" style={{ width: `${barWidth}px` }}>
                    {idx % labelEvery === 0 && (
                      <span className="text-[7px] font-mono text-theme-neutral-300 whitespace-nowrap">{formatBucketLabel(s.bucket, data!.granularity)}</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ) : loading ? (
            <div className="h-64 flex items-center justify-center text-xs font-mono text-theme-neutral-300">LOADING_TELEMETRY...</div>
          ) : (
            <div className="h-64 flex items-center justify-center text-xs font-mono text-theme-neutral-300">[NO_TRAFFIC_DATA_FOR_THIS_RANGE]</div>
          )}
        </div>
      </div>
    </div>
  );
}
