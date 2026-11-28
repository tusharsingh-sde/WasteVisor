"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { AlertCircle, ArrowRight, RefreshCw, Trash2 } from "lucide-react";
import { authClient } from "@/lib/auth/client";
import { UserMenu } from "@/components/UserMenu";
import {
  deleteHistoryEntry,
  fetchCatalogItems,
  fetchHistory,
  fetchImpact,
} from "@/lib/api";
import {
  ACTION_LABELS,
  CONDITION_LABELS,
  formatInr,
  formatKg,
  formatRelativeTime,
  formatTokenLabel,
} from "@/lib/format";
import type { HistoryEntry, ImpactResponse } from "@/lib/types";

const PAGE_SIZE = 50;

export function ImpactView() {
  const containerRef = useRef<HTMLDivElement>(null);
  const co2DisplayRef = useRef<HTMLSpanElement>(null);
  const kgDisplayRef = useRef<HTMLSpanElement>(null);
  const inrDisplayRef = useRef<HTMLSpanElement>(null);
  const prevTotalsRef = useRef({ co2: 0, kg: 0, inr: 0 });
  const rowRefs = useRef<Map<string, HTMLLIElement>>(new Map());

  const [impact, setImpact] = useState<ImpactResponse | null>(null);
  const [historyItems, setHistoryItems] = useState<HistoryEntry[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [itemNames, setItemNames] = useState<Record<string, string>>({});

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const { data: session } = authClient.useSession();

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    setDeleteError(null);
    try {
      const [impactData, historyData, catalogData] = await Promise.all([
        fetchImpact(),
        fetchHistory(PAGE_SIZE, 0),
        fetchCatalogItems().catch(() => null),
      ]);
      setImpact(impactData);
      setHistoryItems(historyData.items);
      setHistoryTotal(historyData.total);
      if (catalogData) {
        const lookup: Record<string, string> = {};
        for (const item of catalogData.items) {
          lookup[item.id] = item.display_name;
        }
        setItemNames(lookup);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Could not load your impact history.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Smooth GSAP tabular counter tween on mount and after delete (screen readers get final value only)
  useGSAP(
    () => {
      if (!impact) return;
      const target = {
        co2: impact.co2e_saved_kg.value,
        kg: impact.kg_diverted.value,
        inr: impact.recovered_value_inr.value,
      };

      const applyFormatted = (vals: { co2: number; kg: number; inr: number }) => {
        if (co2DisplayRef.current) co2DisplayRef.current.textContent = formatKg(vals.co2, 2);
        if (kgDisplayRef.current) kgDisplayRef.current.textContent = formatKg(vals.kg, 2);
        if (inrDisplayRef.current) inrDisplayRef.current.textContent = formatInr(vals.inr);
      };

      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: reduce)", () => {
        applyFormatted(target);
        prevTotalsRef.current = target;
      });
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const state = { ...prevTotalsRef.current };
        gsap.to(state, {
          co2: target.co2,
          kg: target.kg,
          inr: target.inr,
          duration: 0.65,
          ease: "power3.out",
          onUpdate: () => applyFormatted(state),
          onComplete: () => {
            applyFormatted(target);
            prevTotalsRef.current = target;
          },
        });
      });

      return () => mm.revert();
    },
    { scope: containerRef, dependencies: [impact] },
  );

  async function handleLoadMore() {
    if (loadingMore) return;
    setLoadingMore(true);
    setDeleteError(null);
    try {
      const page = await fetchHistory(PAGE_SIZE, historyItems.length);
      setHistoryItems((prev) => [...prev, ...page.items]);
      setHistoryTotal(page.total);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Could not load more history entries.");
    } finally {
      setLoadingMore(false);
    }
  }

  async function handleDelete(entry: HistoryEntry) {
    if (deletingId) return;
    setDeletingId(entry.id);
    setDeleteError(null);

    try {
      await deleteHistoryEntry(entry.id);

      const rowEl = rowRefs.current.get(entry.id);
      const prefersReduced =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      if (rowEl && !prefersReduced) {
        await new Promise<void>((resolve) => {
          gsap.to(rowEl, {
            height: 0,
            opacity: 0,
            marginBottom: 0,
            paddingTop: 0,
            paddingBottom: 0,
            borderWidth: 0,
            duration: 0.28,
            ease: "power3.out",
            onComplete: resolve,
          });
        });
      }

      setHistoryItems((prev) => prev.filter((item) => item.id !== entry.id));
      setHistoryTotal((prev) => Math.max(0, prev - 1));

      // Refetch updated impact totals from backend
      const refreshedImpact = await fetchImpact();
      setImpact(refreshedImpact);
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : "Could not remove this entry. Please try again.",
      );
    } finally {
      setDeletingId(null);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4" aria-label="Loading impact summary">
        <div className="h-32 rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
        <div className="grid grid-cols-2 gap-3">
          <div className="h-24 rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
          <div className="h-24 rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
        </div>
        <div className="h-44 rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
      </div>
    );
  }

  if (errorMessage || !impact) {
    return (
      <section
        role="alert"
        className="space-y-3 rounded-2xl border border-[var(--danger-border)] bg-[var(--danger-surface)] p-4"
      >
        <div className="flex items-start gap-2.5 text-[var(--danger)]">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={1.6} aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-mono-tabular text-[11px] font-medium uppercase tracking-[0.08em]">
              Unable to load impact
            </p>
            <p className="text-[14px] text-[var(--ink)]">{errorMessage}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="wv-pressable inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[var(--ink)] px-4 text-[13px] font-medium text-[var(--canvas)]"
        >
          <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
          Retry
        </button>
      </section>
    );
  }

  return (
    <div ref={containerRef} className="space-y-5">
      <div className="flex items-center justify-between gap-3 pt-1">
        <h1 className="text-[28px] font-bold leading-[1.2] tracking-[-0.025em] text-[var(--ink)]">
          Your Impact
        </h1>
        {session?.user ? (
          <UserMenu user={session.user} />
        ) : (
          <Link
            href="/auth/sign-in"
            className="wv-pressable font-mono-tabular inline-flex h-9 items-center rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 text-[12px] font-medium text-[var(--ink)] hover:border-[var(--accent)]"
          >
            Sign in to sync
          </Link>
        )}
      </div>

      {!session?.user && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-[var(--ink)]">Sync your impact</p>
            <p className="text-[12px] text-[var(--muted)]">
              Sign in to save and access your diverted waste logs across devices.
            </p>
          </div>
          <Link
            href="/auth/sign-in"
            className="wv-pressable shrink-0 rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--on-primary)]"
          >
            Sign In
          </Link>
        </div>
      )}

      {/* Hero CO2e Card */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[13px] font-medium text-[var(--muted)]">CO₂e Saved</span>
          {impact.co2e_saved_kg.is_estimate && (
            <span className="font-mono-tabular rounded-full border border-[var(--border)] bg-[var(--canvas)] px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--muted)]">
              ESTIMATE
            </span>
          )}
        </div>
        <p className="font-mono-tabular mt-2 text-[40px] font-semibold leading-[1.1] tracking-[-0.02em] text-[var(--ink)]">
          <span ref={co2DisplayRef} aria-hidden="true">
            {formatKg(impact.co2e_saved_kg.value, 2)}
          </span>
          <span className="sr-only">{formatKg(impact.co2e_saved_kg.value, 2)}</span>
        </p>
      </section>

      {/* Two-Column Secondary Metrics */}
      <section className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[12px] text-[var(--muted)]">Waste Diverted</span>
            {impact.kg_diverted.is_estimate && (
              <span className="font-mono-tabular text-[9px] uppercase tracking-[0.08em] text-[var(--muted)]">
                ESTIMATE
              </span>
            )}
          </div>
          <p className="font-mono-tabular mt-2 text-[22px] font-semibold text-[var(--ink)]">
            <span ref={kgDisplayRef} aria-hidden="true">
              {formatKg(impact.kg_diverted.value, 2)}
            </span>
            <span className="sr-only">{formatKg(impact.kg_diverted.value, 2)}</span>
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[12px] text-[var(--muted)]">Value Recovered</span>
            {impact.recovered_value_inr.is_estimate && (
              <span className="font-mono-tabular text-[9px] uppercase tracking-[0.08em] text-[var(--muted)]">
                ESTIMATE
              </span>
            )}
          </div>
          <p className="font-mono-tabular mt-2 text-[22px] font-semibold text-[var(--ink)]">
            <span ref={inrDisplayRef} aria-hidden="true">
              {formatInr(impact.recovered_value_inr.value)}
            </span>
            <span className="sr-only">{formatInr(impact.recovered_value_inr.value)}</span>
          </p>
        </div>
      </section>

      {/* Basis Footnote (from backend) */}
      <p className="text-[12px] leading-relaxed text-[var(--muted)]">{impact.basis}</p>

      {/* Delete Error Alert */}
      {deleteError && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-surface)] p-3.5 text-[13px] text-[var(--danger)]"
        >
          {deleteError}
        </div>
      )}

      {/* Completed History */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-mono-tabular text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--muted)]">
            Completed History
          </h2>
          <span className="font-mono-tabular text-[11px] text-[var(--muted)]">
            {historyTotal} {historyTotal === 1 ? "entry" : "entries"}
          </span>
        </div>

        {historyItems.length === 0 ? (
          <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center">
            <p className="text-[16px] font-semibold text-[var(--ink)]">No actions logged yet</p>
            <p className="text-[14px] text-[var(--muted)]">
              Scan an item and mark a recommended action completed to track your household impact.
            </p>
            <div className="pt-1">
              <Link
                href="/"
                className="wv-pressable inline-flex h-[48px] items-center gap-2 rounded-full bg-[var(--accent)] px-5 text-[14px] font-semibold text-[var(--on-primary)]"
              >
                Scan an Item
                <ArrowRight className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
              </Link>
            </div>
          </div>
        ) : (
          <>
            <ul className="space-y-2.5">
              {historyItems.map((entry) => {
                const label = itemNames[entry.item] || formatTokenLabel(entry.item);
                return (
                  <li
                    key={entry.id}
                    ref={(el) => {
                      if (el) {
                        rowRefs.current.set(entry.id, el);
                      } else {
                        rowRefs.current.delete(entry.id);
                      }
                    }}
                    className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="truncate text-[15px] font-semibold text-[var(--ink)]">
                          {label}
                        </p>
                        <p className="text-[13px] text-[var(--muted)]">
                          {ACTION_LABELS[entry.action_type]} · {CONDITION_LABELS[entry.condition]} ·{" "}
                          {formatRelativeTime(entry.completed_at)}
                        </p>
                        <div className="font-mono-tabular flex flex-wrap gap-x-3 gap-y-1 pt-1 text-[12px] text-[var(--ink)]">
                          <span>{formatKg(entry.impact.kg_diverted, 3)} diverted</span>
                          <span>{formatKg(entry.impact.co2e_saved_kg, 2)} CO₂e</span>
                          {entry.recovered_value_inr.value > 0 && (
                            <span className="text-[var(--accent)]">
                              {formatInr(entry.recovered_value_inr.value)}
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={deletingId !== null}
                        onClick={() => void handleDelete(entry)}
                        aria-label={`Remove ${label} from history`}
                        className="wv-pressable flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--canvas)] text-[var(--muted)] hover:border-[var(--danger-border)] hover:text-[var(--danger)] disabled:opacity-40"
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>

            {historyTotal > historyItems.length && (
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => void handleLoadMore()}
                className="wv-pressable flex h-[48px] w-full items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[14px] font-medium text-[var(--ink)] disabled:opacity-45"
              >
                {loadingMore
                  ? "Loading..."
                  : `Load more (${historyTotal - historyItems.length} remaining)`}
              </button>
            )}
          </>
        )}
      </section>
    </div>
  );
}
