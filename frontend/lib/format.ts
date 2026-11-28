import type { ActionType, Condition } from "@/lib/types";

export const ALL_CONDITIONS: readonly Condition[] = [
  "working",
  "damaged",
  "dead",
  "unknown",
] as const;

export const CONDITION_LABELS: Record<Condition, string> = {
  working: "Working",
  damaged: "Damaged",
  dead: "Dead",
  unknown: "Unknown",
};

export const ACTION_LABELS: Record<ActionType, string> = {
  reuse: "Reuse",
  resale: "Resale",
  repair: "Repair",
  donate_refurbish: "Donate or refurbish",
  compost: "Compost",
  recycling: "Recycle",
  authorized_disposal: "Authorized disposal",
  hazardous_collection: "Special or hazardous collection",
  used_cooking_oil_collection: "Used cooking oil collection",
  medicine_takeback: "Pharmacy or authorized medicine take-back",
};

export const SELECTABLE_HAZARDS: readonly string[] = [
  "swollen_battery",
  "damaged_battery",
  "leaking",
  "exposed_wires",
  "mercury",
  "broken_glass",
  "pharmaceutical",
  "hot_liquid",
] as const;

export function formatTokenLabel(raw: string): string {
  return raw
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function formatInr(value: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: value % 1 === 0 ? 0 : 2,
  }).format(value);
}

export function formatKg(value: number, maxDecimals = 2): string {
  const formatted = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: value === 0 ? 1 : 0,
    maximumFractionDigits: maxDecimals,
  }).format(value);
  return `${formatted} kg`;
}

export function formatRelativeTime(isoDate: string): string {
  const timestamp = Date.parse(isoDate);
  if (Number.isNaN(timestamp)) {
    return isoDate;
  }

  const diffSeconds = Math.round((timestamp - Date.now()) / 1000);
  const absSeconds = Math.abs(diffSeconds);
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

  if (absSeconds < 60) {
    return rtf.format(diffSeconds, "second");
  }
  const diffMinutes = Math.round(diffSeconds / 60);
  if (Math.abs(diffMinutes) < 60) {
    return rtf.format(diffMinutes, "minute");
  }
  const diffHours = Math.round(diffMinutes / 60);
  if (Math.abs(diffHours) < 24) {
    return rtf.format(diffHours, "hour");
  }
  const diffDays = Math.round(diffHours / 24);
  if (Math.abs(diffDays) < 30) {
    return rtf.format(diffDays, "day");
  }
  const diffMonths = Math.round(diffDays / 30);
  if (Math.abs(diffMonths) < 12) {
    return rtf.format(diffMonths, "month");
  }
  return rtf.format(Math.round(diffMonths / 12), "year");
}
