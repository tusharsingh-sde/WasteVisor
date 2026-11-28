"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  MapPin,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import {
  ACTION_LABELS,
  CONDITION_LABELS,
  formatInr,
  formatKg,
  formatTokenLabel,
} from "@/lib/format";
import type {
  ActionType,
  CompleteActionResponse,
  GuideResponse,
  RecommendationResult,
  RecommendedAction,
} from "@/lib/types";

interface SafetyBannerProps {
  selectedHazards: string[];
  safetyBodyText: string;
  bannerRef?: React.RefObject<HTMLElement | null>;
}

function SafetyBanner({ selectedHazards, safetyBodyText, bannerRef }: SafetyBannerProps) {
  return (
    <section
      ref={bannerRef}
      role="alert"
      className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-surface)] p-3.5"
    >
      <div className="flex items-start gap-2.5">
        <ShieldAlert
          className="mt-0.5 h-5 w-5 shrink-0 text-[var(--danger)]"
          strokeWidth={1.7}
          aria-hidden="true"
        />
        <div className="space-y-1">
          <p className="font-mono-tabular text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--danger)]">
            Safety Notice
            {selectedHazards.length > 0
              ? ` · ${selectedHazards.map(formatTokenLabel).join(", ")}`
              : ""}
          </p>
          <p className="text-[13px] font-medium leading-snug text-[var(--ink)]">
            {safetyBodyText}
          </p>
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Step 3: Choose Action Screen (Clean Selectable Option Cards)               */
/* -------------------------------------------------------------------------- */

interface PlanOptionsStepProps {
  plan: RecommendationResult;
  itemDisplayName: string;
  selectedHazards: string[];
  onBackToConfirm: () => void;
  onSelectAction: (action: RecommendedAction) => void;
}

export function PlanOptionsStep({
  plan,
  itemDisplayName,
  selectedHazards,
  onBackToConfirm,
  onSelectAction,
}: PlanOptionsStepProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const safetyBannerRef = useRef<HTMLElement>(null);

  const backendSafetyWarning =
    plan.recommended_actions.find((a) => a.safety_warning)?.safety_warning ?? null;
  const showSafetyBanner = selectedHazards.length > 0 || Boolean(backendSafetyWarning);
  const safetyBodyText =
    backendSafetyWarning ||
    (selectedHazards.length > 0 && plan.safe_guidance) ||
    selectedHazards.map(formatTokenLabel).join(" · ");

  useGSAP(
    () => {
      if (!showSafetyBanner || !safetyBannerRef.current) return;
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          safetyBannerRef.current,
          { y: -8, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.28, ease: "expo.out" },
        );
        gsap.fromTo(
          safetyBannerRef.current,
          { outline: "2px solid var(--danger)" },
          {
            outline: "2px solid transparent",
            duration: 0.75,
            delay: 0.12,
            ease: "power3.out",
          },
        );
      });
      return () => mm.revert();
    },
    { scope: containerRef, dependencies: [showSafetyBanner, safetyBodyText] },
  );

  return (
    <div ref={containerRef} className="space-y-4">
      {/* Top Bar */}
      <div className="wv-stagger flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBackToConfirm}
          className="wv-pressable inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 text-[13px] font-medium text-[var(--ink)]"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
          Edit Details
        </button>

        <span className="font-mono-tabular text-[11px] uppercase tracking-[0.08em] text-[var(--muted)]">
          Step 3 of 4
        </span>
      </div>

      {/* Heading */}
      <section className="wv-stagger space-y-1">
        <p className="font-mono-tabular text-[11px] uppercase tracking-[0.08em] text-[var(--muted)]">
          {itemDisplayName} · {CONDITION_LABELS[plan.condition]}
        </p>
        <h1 className="text-[24px] font-bold leading-[1.2] tracking-[-0.02em] text-[var(--ink)]">
          Choose your next step
        </h1>
        <p className="text-[14px] text-[var(--muted)]">
          Select an option below to open its step-by-step guide and preparation checklist.
        </p>
      </section>

      {/* Non-sticky Safety Banner (zero overlap on scroll) */}
      {showSafetyBanner && (
        <div className="wv-stagger">
          <SafetyBanner
            bannerRef={safetyBannerRef}
            selectedHazards={selectedHazards}
            safetyBodyText={safetyBodyText}
          />
        </div>
      )}

      {/* Confirmation Notice */}
      {plan.needs_confirmation && (
        <section
          role="status"
          className="wv-stagger flex items-start gap-2.5 rounded-xl border border-[var(--warning-border)] bg-[var(--warning-surface)] p-3.5"
        >
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warning)]"
            strokeWidth={1.6}
            aria-hidden="true"
          />
          <div className="space-y-1">
            <p className="font-mono-tabular text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--warning)]">
              Confirmation Recommended
            </p>
            {plan.safe_guidance && (
              <p className="text-[13px] leading-relaxed text-[var(--ink)]">{plan.safe_guidance}</p>
            )}
          </div>
        </section>
      )}

      {/* Selectable Action Option Cards */}
      {plan.recommended_actions.length > 0 ? (
        <div className="space-y-3">
          {plan.recommended_actions.map((action, idx) => {
            const isRecommended = idx === 0;
            return (
              <button
                key={`${action.rank}-${action.action_type}`}
                type="button"
                onClick={() => onSelectAction(action)}
                className={`wv-stagger wv-pressable block w-full rounded-2xl border bg-[var(--surface)] p-4 text-left transition-colors hover:border-[var(--accent)] ${
                  isRecommended ? "border-[var(--accent)]" : "border-[var(--border)]"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`font-mono-tabular inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.08em] ${
                          isRecommended
                            ? "bg-[var(--accent)] text-[var(--on-primary)]"
                            : "border border-[var(--border)] bg-[var(--canvas)] text-[var(--muted)]"
                        }`}
                      >
                        {isRecommended ? `Rank #${action.rank} · Recommended` : `Option #${action.rank}`}
                      </span>
                      <span className="font-mono-tabular inline-flex items-center gap-1 text-[11px] text-[var(--muted)]">
                        <Clock className="h-3 w-3" strokeWidth={1.6} aria-hidden="true" />~
                        {action.effort_minutes} min
                      </span>
                    </div>

                    <h2 className="text-[18px] font-bold tracking-[-0.015em] text-[var(--ink)]">
                      {ACTION_LABELS[action.action_type]}
                    </h2>

                    <p className="text-[13px] leading-relaxed text-[var(--muted)]">
                      {action.why_best}
                    </p>

                    {/* Compact Metric Preview Pills */}
                    {(action.impact !== null || action.estimated_value_inr !== null) && (
                      <div className="font-mono-tabular flex flex-wrap gap-2 pt-1 text-[11px] text-[var(--ink)]">
                        {action.impact !== null && (
                          <span className="rounded-full border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1">
                            {formatKg(action.impact.co2e_saved_kg, 2)} CO₂e
                          </span>
                        )}
                        {action.estimated_value_inr !== null && (
                          <span className="rounded-full border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1 text-[var(--accent)]">
                            {formatInr(action.estimated_value_inr.min)}–
                            {formatInr(action.estimated_value_inr.max)}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <span className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--canvas)] text-[var(--ink)]">
                    <ChevronRight className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <section className="wv-stagger space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <h2 className="text-[18px] font-semibold text-[var(--ink)]">
            No specific action available yet
          </h2>
          <p className="text-[14px] leading-relaxed text-[var(--muted)]">
            {plan.safe_guidance ||
              "Confirm a supported household item so WasteVisor can rank safe actions."}
          </p>
          <button
            type="button"
            onClick={onBackToConfirm}
            className="wv-pressable inline-flex min-h-[46px] items-center rounded-full bg-[var(--ink)] px-5 text-[14px] font-medium text-[var(--canvas)]"
          >
            Select a Supported Item
          </button>
        </section>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Step 4: Dedicated Action Guide + Checklist + Complete Screen               */
/* -------------------------------------------------------------------------- */

interface ActionGuideStepProps {
  plan: RecommendationResult;
  action: RecommendedAction;
  itemDisplayName: string;
  isCatalogItem: boolean;
  selectedHazards: string[];
  guide: GuideResponse | null;
  guideLoading: boolean;
  guideError: string | null;
  onRetryGuide: () => void;
  completingAction: ActionType | null;
  completedReceipt: CompleteActionResponse | null;
  completeError: string | null;
  onBackToOptions: () => void;
  onScanAnother: () => void;
  onCompleteAction: (action: RecommendedAction, recoveredValueInr?: number) => void;
}

export function ActionGuideStep({
  plan,
  action,
  itemDisplayName,
  isCatalogItem,
  selectedHazards,
  guide,
  guideLoading,
  guideError,
  onRetryGuide,
  completingAction,
  completedReceipt,
  completeError,
  onBackToOptions,
  onScanAnother,
  onCompleteAction,
}: ActionGuideStepProps) {
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});
  const [resaleInput, setResaleInput] = useState("");
  const [resaleError, setResaleError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const effectiveSafetyWarning = guide?.safety_warning || action.safety_warning;
  const showSafetyBanner = selectedHazards.length > 0 || Boolean(effectiveSafetyWarning);
  const safetyBodyText =
    effectiveSafetyWarning ||
    (selectedHazards.length > 0 && plan.safe_guidance) ||
    selectedHazards.map(formatTokenLabel).join(" · ");

  const checklistItems = guide ? guide.preparation_checklist : action.preparation_checklist;
  const stepItems = guide ? guide.steps : action.next_steps;

  const showResaleInput =
    action.action_type === "resale" && action.estimated_value_inr !== null && isCatalogItem;
  const isPlanCompleted = completedReceipt !== null;
  const isCompleting = completingAction !== null;

  function toggleChecklist(idx: number) {
    setCheckedSteps((prev) => ({ ...prev, [idx]: !prev[idx] }));
  }

  async function handleCopyListing(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for non-HTTPS LAN contexts where clipboard API may be restricted
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  }

  function handleMarkCompleted() {
    setResaleError(null);
    if (showResaleInput && resaleInput.trim() !== "") {
      const parsed = Number(resaleInput.trim());
      if (!Number.isFinite(parsed) || parsed < 0) {
        setResaleError("Enter a valid non-negative INR amount, or leave blank.");
        return;
      }
      onCompleteAction(action, parsed);
      return;
    }
    onCompleteAction(action);
  }

  const mapsHref = guide?.maps_query
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(guide.maps_query)}`
    : null;

  return (
    <div className="space-y-4">
      {/* Back to Options Bar */}
      <div className="wv-stagger flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBackToOptions}
          className="wv-pressable inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 text-[13px] font-medium text-[var(--ink)]"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
          Change Option
        </button>

        <span className="font-mono-tabular text-[11px] uppercase tracking-[0.08em] text-[var(--muted)]">
          Step 4 of 4
        </span>
      </div>

      {/* Non-sticky Safety Banner */}
      {showSafetyBanner && (
        <div className="wv-stagger">
          <SafetyBanner selectedHazards={selectedHazards} safetyBodyText={safetyBodyText} />
        </div>
      )}

      {/* Completion Confirmation Receipt */}
      {completedReceipt && (
        <section
          role="status"
          aria-live="polite"
          className="wv-stagger space-y-3 rounded-2xl border border-[var(--accent)] bg-[var(--surface)] p-4"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2
              className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent)]"
              strokeWidth={1.7}
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="font-mono-tabular text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--accent)]">
                Action Logged
              </p>
              <p className="text-[15px] font-semibold text-[var(--ink)]">
                {ACTION_LABELS[completedReceipt.history_entry.action_type]} recorded for{" "}
                {itemDisplayName}.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              href="/impact"
              className="wv-pressable inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-[13px] font-semibold text-[var(--on-primary)]"
            >
              View Impact
              <ArrowUpRight className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
            </Link>
            <button
              type="button"
              onClick={onScanAnother}
              className="wv-pressable inline-flex min-h-[44px] items-center rounded-full border border-[var(--border)] bg-[var(--canvas)] px-4 text-[13px] font-medium text-[var(--ink)]"
            >
              Scan Another Item
            </button>
          </div>
        </section>
      )}

      {/* Complete Request Error */}
      {completeError && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-surface)] p-3.5 text-[13px] text-[var(--danger)]"
        >
          {completeError}
        </div>
      )}

      {/* Full Guide Card */}
      <article className="wv-stagger space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`font-mono-tabular inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.08em] ${
                action.rank === 1
                  ? "bg-[var(--accent)] text-[var(--on-primary)]"
                  : "border border-[var(--border)] bg-[var(--canvas)] text-[var(--muted)]"
              }`}
            >
              {action.rank === 1 ? "Rank #1 · Recommended" : `Option #${action.rank}`}
            </span>
            {guide?.source === "groq" && (
              <span className="font-mono-tabular rounded-full border border-[var(--border)] bg-[var(--canvas)] px-2 py-0.5 text-[10px] uppercase tracking-[0.06em] text-[var(--muted)]">
                Tailored
              </span>
            )}
          </div>

          <span className="font-mono-tabular inline-flex items-center gap-1 text-[11px] text-[var(--muted)]">
            <Clock className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />~
            {action.effort_minutes} min
          </span>
        </div>

        <div className="space-y-1.5">
          <h1 className="text-[22px] font-bold tracking-[-0.02em] text-[var(--ink)]">
            {ACTION_LABELS[action.action_type]}
          </h1>
          <p className="text-[14px] leading-relaxed text-[var(--muted)]">{action.why_best}</p>
        </div>

        {/* Impact & Value Metrics */}
        {(action.impact !== null || action.estimated_value_inr !== null) && (
          <div className="grid grid-cols-2 gap-2">
            {action.impact !== null && (
              <>
                <div className="rounded-xl border border-[var(--border)] bg-[var(--canvas)] p-3">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[12px] text-[var(--muted)]">Diverted</span>
                    {action.impact.is_estimate && (
                      <span className="font-mono-tabular text-[9px] uppercase tracking-[0.08em] text-[var(--muted)]">
                        ESTIMATE
                      </span>
                    )}
                  </div>
                  <p className="font-mono-tabular mt-1 text-[17px] font-semibold text-[var(--ink)]">
                    {formatKg(action.impact.kg_diverted, 3)}
                  </p>
                </div>

                <div className="rounded-xl border border-[var(--border)] bg-[var(--canvas)] p-3">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[12px] text-[var(--muted)]">CO₂e Saved</span>
                    {action.impact.is_estimate && (
                      <span className="font-mono-tabular text-[9px] uppercase tracking-[0.08em] text-[var(--muted)]">
                        ESTIMATE
                      </span>
                    )}
                  </div>
                  <p className="font-mono-tabular mt-1 text-[17px] font-semibold text-[var(--ink)]">
                    {formatKg(action.impact.co2e_saved_kg, 2)}
                  </p>
                </div>
              </>
            )}

            {action.estimated_value_inr !== null && (
              <div className="col-span-2 rounded-xl border border-[var(--border)] bg-[var(--canvas)] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] text-[var(--muted)]">Indicative Value Range</span>
                  {action.estimated_value_inr.is_estimate && (
                    <span className="font-mono-tabular text-[9px] uppercase tracking-[0.08em] text-[var(--muted)]">
                      ESTIMATE
                    </span>
                  )}
                </div>
                <p className="font-mono-tabular mt-1 text-[18px] font-semibold text-[var(--ink)]">
                  {formatInr(action.estimated_value_inr.min)} –{" "}
                  {formatInr(action.estimated_value_inr.max)}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Guide Loading Skeleton OR Content */}
        {guideLoading ? (
          <div role="status" aria-live="polite" className="space-y-3 py-1">
            <p className="font-mono-tabular text-[11px] uppercase tracking-[0.08em] text-[var(--accent)]">
              Tailoring guide for {itemDisplayName}...
            </p>
            <div className="h-11 rounded-xl bg-[var(--canvas)] animate-pulse" />
            <div className="h-11 rounded-xl bg-[var(--canvas)] animate-pulse" />
            <div className="h-24 rounded-xl bg-[var(--canvas)] animate-pulse" />
          </div>
        ) : (
          <>
            {guideError && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--canvas)] px-3 py-2.5 text-[12px] text-[var(--muted)]">
                <span>Showing standard guide (tailored guide unavailable).</span>
                <button
                  type="button"
                  onClick={onRetryGuide}
                  className="font-mono-tabular inline-flex items-center gap-1 text-[11px] uppercase tracking-[0.06em] text-[var(--accent)]"
                >
                  <RefreshCw className="h-3 w-3" strokeWidth={1.6} aria-hidden="true" />
                  Retry
                </button>
              </div>
            )}

            {/* Preparation Checklist */}
            {checklistItems.length > 0 && (
              <div className="space-y-2">
                <h2 className="font-mono-tabular text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--muted)]">
                  Preparation Checklist
                </h2>
                <ul className="space-y-1.5">
                  {checklistItems.map((step, index) => {
                    const checked = Boolean(checkedSteps[index]);
                    return (
                      <li key={step}>
                        <label className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-xl border border-[var(--border)] bg-[var(--canvas)] px-3 py-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleChecklist(index)}
                            className="sr-only"
                          />
                          <span
                            aria-hidden="true"
                            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                              checked
                                ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-primary)]"
                                : "border-[var(--border)] bg-[var(--surface)] text-transparent"
                            }`}
                          >
                            <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 fill-none">
                              <path
                                d="M3.5 8.5L6.5 11.5L12.5 4.5"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                style={{
                                  strokeDasharray: 20,
                                  strokeDashoffset: checked ? 0 : 20,
                                  transition:
                                    "stroke-dashoffset 220ms cubic-bezier(0.22, 1, 0.36, 1)",
                                }}
                              />
                            </svg>
                          </span>
                          <span
                            className={`text-[14px] leading-snug ${
                              checked ? "line-through text-[var(--muted)]" : "text-[var(--ink)]"
                            }`}
                          >
                            {step}
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {/* Step-by-Step Guide */}
            {stepItems.length > 0 && (
              <div className="space-y-2">
                <h2 className="font-mono-tabular text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--muted)]">
                  Step-by-Step Guide
                </h2>
                <ol className="space-y-2">
                  {stepItems.map((step, index) => (
                    <li key={step} className="flex items-start gap-2.5 text-[14px] leading-snug">
                      <span className="font-mono-tabular mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--canvas)] text-[11px] font-medium text-[var(--muted)]">
                        {index + 1}
                      </span>
                      <span className="text-[var(--ink)]">{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {/* Practical Action Kit (Listing Copy / Technician Questions / Compost Ratio / Maps) */}
            {guide &&
              (guide.helper_items.length > 0 || guide.copyable_text || mapsHref) && (
                <section className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--canvas)] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-mono-tabular text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--ink)]">
                      {guide.helper_title}
                    </h2>
                    <span className="font-mono-tabular text-[10px] uppercase tracking-[0.06em] text-[var(--muted)]">
                      Action Kit
                    </span>
                  </div>

                  {guide.helper_items.length > 0 && (
                    <ul className="space-y-1.5 text-[13px] leading-snug text-[var(--muted)]">
                      {guide.helper_items.map((tip) => (
                        <li key={tip} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]" />
                          <span>{tip}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {guide.copyable_text && (
                    <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
                      <p className="whitespace-pre-line text-[13px] leading-relaxed text-[var(--ink)]">
                        {guide.copyable_text}
                      </p>
                      <button
                        type="button"
                        onClick={() => void handleCopyListing(guide.copyable_text!)}
                        className="wv-pressable inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--canvas)] px-3.5 text-[12px] font-medium text-[var(--ink)]"
                      >
                        {copied ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.8} aria-hidden="true" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                            Copy Listing Text
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {mapsHref && (
                    <a
                      href={mapsHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="wv-pressable flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 text-[13px] font-semibold text-[var(--ink)] hover:border-[var(--accent)]"
                    >
                      <MapPin className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.6} aria-hidden="true" />
                      Find Nearby Drop-Off on Google Maps
                      <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                    </a>
                  )}
                </section>
              )}
          </>
        )}

        {/* Basis Note */}
        {(action.impact?.basis || action.estimated_value_inr?.basis) && (
          <p className="text-[12px] leading-relaxed text-[var(--muted)]">
            {action.impact?.basis || action.estimated_value_inr?.basis}
          </p>
        )}

        {/* Optional Resale Value Input */}
        {showResaleInput && !isPlanCompleted && (
          <div className="space-y-1.5 border-t border-[var(--border)] pt-3">
            <label
              htmlFor="resale-inr-input"
              className="font-mono-tabular block text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--muted)]"
            >
              Recovered Amount in INR (Optional)
            </label>
            <input
              id="resale-inr-input"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              placeholder="Leave blank if not sold yet"
              value={resaleInput}
              onChange={(e) => {
                setResaleInput(e.target.value);
                if (resaleError) setResaleError(null);
              }}
              disabled={isCompleting}
              className="font-mono-tabular min-h-[46px] w-full rounded-xl border border-[var(--border)] bg-[var(--canvas)] px-3.5 text-[15px] text-[var(--ink)]"
            />
            {resaleError && <p className="text-[12px] text-[var(--danger)]">{resaleError}</p>}
          </div>
        )}

        {/* Primary CTA */}
        {!isPlanCompleted && isCatalogItem && (
          <button
            type="button"
            disabled={isCompleting}
            onClick={handleMarkCompleted}
            className="wv-pressable flex h-[52px] w-full items-center justify-center rounded-full bg-[var(--accent)] px-5 text-[15px] font-semibold text-[var(--on-primary)] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {isCompleting ? "Saving..." : "Mark Action Completed"}
          </button>
        )}

        {!isCatalogItem && (
          <p className="rounded-xl border border-[var(--border)] bg-[var(--canvas)] p-3 text-[13px] text-[var(--muted)]">
            Impact logging is available only for items in the WasteVisor catalog. Go back to Edit
            Details if this matches a supported catalog item.
          </p>
        )}
      </article>
    </div>
  );
}
