"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  Clock,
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
  RecommendationResult,
  RecommendedAction,
} from "@/lib/types";

interface PlanStepProps {
  plan: RecommendationResult;
  itemDisplayName: string;
  isCatalogItem: boolean;
  selectedHazards: string[];
  completingAction: ActionType | null;
  completedReceipt: CompleteActionResponse | null;
  completeError: string | null;
  onBackToConfirm: () => void;
  onScanAnother: () => void;
  onCompleteAction: (action: RecommendedAction, recoveredValueInr?: number) => void;
}

interface ActionCardProps {
  action: RecommendedAction;
  isPrimary: boolean;
  isCatalogItem: boolean;
  isCompleting: boolean;
  isPlanCompleted: boolean;
  onComplete: (action: RecommendedAction, recoveredValueInr?: number) => void;
}

function ActionCard({
  action,
  isPrimary,
  isCatalogItem,
  isCompleting,
  isPlanCompleted,
  onComplete,
}: ActionCardProps) {
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});
  const [resaleInput, setResaleInput] = useState("");
  const [resaleError, setResaleError] = useState<string | null>(null);

  const showResaleInput =
    action.action_type === "resale" && action.estimated_value_inr !== null && isCatalogItem;

  function toggleChecklist(idx: number) {
    setCheckedSteps((prev) => ({ ...prev, [idx]: !prev[idx] }));
  }

  function handleMarkCompleted() {
    setResaleError(null);
    if (showResaleInput && resaleInput.trim() !== "") {
      const parsed = Number(resaleInput.trim());
      if (!Number.isFinite(parsed) || parsed < 0) {
        setResaleError("Enter a valid non-negative INR amount, or leave blank.");
        return;
      }
      onComplete(action, parsed);
      return;
    }
    onComplete(action);
  }

  return (
    <article className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className={`font-mono-tabular inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.08em] ${
            isPrimary
              ? "bg-[var(--accent)] text-[var(--on-primary)]"
              : "border border-[var(--border)] bg-[var(--canvas)] text-[var(--muted)]"
          }`}
        >
          {isPrimary ? `Rank #${action.rank} · Best Action` : `Rank #${action.rank}`}
        </span>

        <span className="font-mono-tabular inline-flex items-center gap-1 text-[11px] text-[var(--muted)]">
          <Clock className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />~
          {action.effort_minutes} min
        </span>
      </div>

      {/* Action Title & Why */}
      <div className="space-y-1.5">
        <h2 className="text-[20px] font-bold tracking-[-0.02em] text-[var(--ink)]">
          {ACTION_LABELS[action.action_type]}
        </h2>
        <p className="text-[14px] leading-relaxed text-[var(--muted)]">{action.why_best}</p>
      </div>

      {/* Impact & Value Metrics — render ONLY when present */}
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

      {/* Preparation Checklist (Real Checkboxes + SVG Checkmark Stroke) */}
      {action.preparation_checklist.length > 0 && (
        <div className="space-y-2">
          <h3 className="font-mono-tabular text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--muted)]">
            Preparation Checklist
          </h3>
          <ul className="space-y-1.5">
            {action.preparation_checklist.map((step, index) => {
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
                            transition: "stroke-dashoffset 220ms cubic-bezier(0.22, 1, 0.36, 1)",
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

      {/* Next Steps */}
      {action.next_steps.length > 0 && (
        <div className="space-y-2">
          <h3 className="font-mono-tabular text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--muted)]">
            Next Steps
          </h3>
          <ol className="space-y-2">
            {action.next_steps.map((step, index) => (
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

      {/* Basis Note (from backend) */}
      {(action.impact?.basis || action.estimated_value_inr?.basis) && (
        <p className="text-[12px] leading-relaxed text-[var(--muted)]">
          {action.impact?.basis || action.estimated_value_inr?.basis}
        </p>
      )}

      {/* Optional Resale Value Input */}
      {showResaleInput && !isPlanCompleted && (
        <div className="space-y-1.5 border-t border-[var(--border)] pt-3">
          <label
            htmlFor={`resale-inr-${action.rank}`}
            className="font-mono-tabular block text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--muted)]"
          >
            Recovered Amount in INR (Optional)
          </label>
          <input
            id={`resale-inr-${action.rank}`}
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

      {/* Completion Button (Catalog items only) */}
      {!isPlanCompleted && isCatalogItem && (
        <button
          type="button"
          disabled={isCompleting}
          onClick={handleMarkCompleted}
          className={`wv-pressable flex h-[52px] w-full items-center justify-center rounded-full px-5 text-[15px] font-semibold disabled:cursor-not-allowed disabled:opacity-45 ${
            isPrimary
              ? "bg-[var(--accent)] text-[var(--on-primary)]"
              : "border border-[var(--border)] bg-[var(--canvas)] text-[var(--ink)]"
          }`}
        >
          {isCompleting ? "Saving..." : "Mark Action Completed"}
        </button>
      )}
    </article>
  );
}

export function PlanStep({
  plan,
  itemDisplayName,
  isCatalogItem,
  selectedHazards,
  completingAction,
  completedReceipt,
  completeError,
  onBackToConfirm,
  onScanAnother,
  onCompleteAction,
}: PlanStepProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const safetyBannerRef = useRef<HTMLElement>(null);

  const primaryAction = plan.recommended_actions[0] ?? null;
  const alternativeActions = plan.recommended_actions.slice(1);
  const backendSafetyWarning =
    plan.recommended_actions.find((a) => a.safety_warning)?.safety_warning ?? null;

  const showSafetyBanner = selectedHazards.length > 0 || Boolean(backendSafetyWarning);
  const safetyBodyText =
    backendSafetyWarning ||
    (selectedHazards.length > 0 && plan.safe_guidance) ||
    selectedHazards.map(formatTokenLabel).join(" · ");

  // Safety banner immediate entrance + single subtle border-emphasis pulse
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
      {/* Sub-navigation */}
      <div className="wv-stagger flex items-center justify-between">
        <button
          type="button"
          onClick={onBackToConfirm}
          className="wv-pressable inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 text-[13px] font-medium text-[var(--ink)]"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
          Edit Details
        </button>

        <span className="font-mono-tabular text-[11px] uppercase tracking-[0.08em] text-[var(--muted)]">
          {itemDisplayName} · {CONDITION_LABELS[plan.condition]}
        </span>
      </div>

      {/* Pinned Safety Alert Banner (Above all actions) */}
      {showSafetyBanner && (
        <section
          ref={safetyBannerRef}
          role="alert"
          className="sticky top-[70px] z-20 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-surface)] p-3.5"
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
      )}

      {/* Confirmation / Safe Guidance Notice (when needs_confirmation is true) */}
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

      {/* Primary Action Card OR Empty Actions Guidance */}
      {primaryAction ? (
        <div className="wv-stagger">
          <ActionCard
            action={primaryAction}
            isPrimary
            isCatalogItem={isCatalogItem}
            isCompleting={completingAction !== null}
            isPlanCompleted={completedReceipt !== null}
            onComplete={onCompleteAction}
          />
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

      {/* Unlisted item note explaining why logging is disabled */}
      {!isCatalogItem && primaryAction && (
        <p className="wv-stagger rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 text-[13px] text-[var(--muted)]">
          Impact logging is available only for items in the WasteVisor catalog. Go back to Edit
          Details if this matches a supported catalog item.
        </p>
      )}

      {/* Alternative Ranked Actions (Expandable) */}
      {alternativeActions.length > 0 && (
        <details className="wv-stagger group rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
          <summary className="flex min-h-[52px] cursor-pointer list-none items-center justify-between px-4 text-[14px] font-semibold text-[var(--ink)]">
            <span>
              Other Ranked Options ({alternativeActions.length})
            </span>
            <ChevronDown
              className="h-4 w-4 text-[var(--muted)] transition-transform group-open:rotate-180"
              strokeWidth={1.6}
              aria-hidden="true"
            />
          </summary>
          <div className="space-y-3 border-t border-[var(--border)] p-3">
            {alternativeActions.map((action) => (
              <ActionCard
                key={`${action.rank}-${action.action_type}`}
                action={action}
                isPrimary={false}
                isCatalogItem={isCatalogItem}
                isCompleting={completingAction !== null}
                isPlanCompleted={completedReceipt !== null}
                onComplete={onCompleteAction}
              />
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
