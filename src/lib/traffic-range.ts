export type TrafficPreset = "24h" | "7d" | "30d" | "3m" | "6m" | "1y" | "lifetime" | "custom";

export const TRAFFIC_PRESETS: { value: TrafficPreset; label: string }[] = [
  { value: "24h", label: "24H" },
  { value: "7d", label: "7D" },
  { value: "30d", label: "30D" },
  { value: "3m", label: "3M" },
  { value: "6m", label: "6M" },
  { value: "1y", label: "1Y" },
  { value: "lifetime", label: "LIFETIME" },
  { value: "custom", label: "CUSTOM" },
];
