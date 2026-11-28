"use client";

import { AlertTriangle, ArrowLeft, Check, Lock, RefreshCw, ShieldAlert } from "lucide-react";
import {
  ALL_CONDITIONS,
  CONDITION_LABELS,
  formatTokenLabel,
  SELECTABLE_HAZARDS,
} from "@/lib/format";
import type { CatalogItem, Condition, Identification } from "@/lib/types";

interface ConfirmStepProps {
  identification: Identification | null;
  previewUrl: string | null;
  catalogItems: CatalogItem[];
  catalogLoading: boolean;
  catalogError: string | null;
  onRetryCatalog: () => void;
  selectedItem: string;
  selectedCondition: Condition;
  lockedHazards: string[];
  addedHazards: string[];
  isSubmitting: boolean;
  submitError: string | null;
  onBack: () => void;
  onChangeItem: (itemId: string) => void;
  onChangeCondition: (condition: Condition) => void;
  onToggleHazard: (hazard: string) => void;
  onSubmit: () => void;
}

export function ConfirmStep({
  identification,
  previewUrl,
  catalogItems,
  catalogLoading,
  catalogError,
  onRetryCatalog,
  selectedItem,
  selectedCondition,
  lockedHazards,
  addedHazards,
  isSubmitting,
  submitError,
  onBack,
  onChangeItem,
  onChangeCondition,
  onToggleHazard,
  onSubmit,
}: ConfirmStepProps) {
  const lockedSet = new Set(lockedHazards);
  const addedSet = new Set(addedHazards);
  const selectedCatalogItem = catalogItems.find((item) => item.id === selectedItem) ?? null;
  const isUnlistedSelection = selectedItem !== "" && selectedCatalogItem === null;

  const supportedConditions = new Set<Condition>(
    selectedCatalogItem ? selectedCatalogItem.conditions : ALL_CONDITIONS,
  );

  // Only show relevant hazards for known catalog items; fall back to general list for unlisted
  const hazardOptions = selectedCatalogItem
    ? Array.from(new Set([...lockedHazards, ...selectedCatalogItem.hazard_flags]))
    : Array.from(new Set([...lockedHazards, ...SELECTABLE_HAZARDS]));

  const confidencePercent =
    identification !== null ? Math.round(identification.confidence * 100) : null;

  return (
    <div className="space-y-5">
      {/* Sub-navigation */}
      <div className="wv-stagger flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="wv-pressable inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 text-[13px] font-medium text-[var(--ink)]"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
          Rescan
        </button>
        <span className="font-mono-tabular text-[11px] uppercase tracking-[0.08em] text-[var(--muted)]">
          Step 2 of 4
        </span>
      </div>

      {/* Detected Item Summary */}
      <section className="wv-stagger flex items-center gap-3.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
        {previewUrl && (
          <img
            src={previewUrl}
            alt="Scanned item preview"
            className="h-16 w-16 shrink-0 rounded-xl border border-[var(--border)] object-cover"
          />
        )}
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono-tabular rounded-full border border-[var(--border)] bg-[var(--canvas)] px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.06em] text-[var(--muted)]">
              {formatTokenLabel(
                selectedCatalogItem?.category || identification?.category || "unknown",
              )}
            </span>
            {confidencePercent !== null && (
              <span className="font-mono-tabular text-[11px] font-medium text-[var(--accent)]">
                {confidencePercent}% MATCH
              </span>
            )}
          </div>
          <h1 className="truncate text-[18px] font-semibold tracking-[-0.015em] text-[var(--ink)]">
            {selectedCatalogItem?.display_name ||
              (selectedItem ? formatTokenLabel(selectedItem) : "Select household item")}
          </h1>
          {identification && identification.material.length > 0 && (
            <p className="truncate text-[13px] text-[var(--muted)]">
              Materials: {identification.material.map(formatTokenLabel).join(", ")}
            </p>
          )}
        </div>
      </section>

      {/* Low Confidence / Confirmation Required Banner */}
      {identification?.needs_confirmation && (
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
              Confirmation Required
            </p>
            <p className="text-[13px] leading-relaxed text-[var(--ink)]">
              {identification.safe_guidance ||
                "Confidence is low or the item is outside the exact catalog. Verify the item, condition, and visible hazards before continuing."}
            </p>
          </div>
        </section>
      )}

      {/* Item Selector */}
      <section className="wv-stagger space-y-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="flex items-center justify-between">
          <label
            htmlFor="wv-item-select"
            className="font-mono-tabular text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--muted)]"
          >
            Item
          </label>
          {catalogError && (
            <button
              type="button"
              onClick={onRetryCatalog}
              className="font-mono-tabular inline-flex items-center gap-1 text-[11px] uppercase tracking-[0.06em] text-[var(--accent)]"
            >
              <RefreshCw className="h-3 w-3" strokeWidth={1.6} aria-hidden="true" />
              Reload catalog
            </button>
          )}
        </div>

        <select
          id="wv-item-select"
          value={selectedItem}
          disabled={catalogLoading || isSubmitting}
          onChange={(e) => onChangeItem(e.target.value)}
          className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--canvas)] px-3.5 text-[15px] font-medium text-[var(--ink)]"
        >
          {isUnlistedSelection && (
            <option value={selectedItem}>
              {formatTokenLabel(selectedItem)} (Unlisted item)
            </option>
          )}
          {selectedItem === "" && <option value="">Choose an item...</option>}
          {catalogItems.map((item) => (
            <option key={item.id} value={item.id}>
              {item.display_name} — {formatTokenLabel(item.category)}
            </option>
          ))}
        </select>

        {catalogError && <p className="text-[12px] text-[var(--danger)]">{catalogError}</p>}
      </section>

      {/* Condition Pills */}
      <section className="wv-stagger space-y-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <span className="font-mono-tabular block text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--muted)]">
          Condition
        </span>
        <div role="radiogroup" aria-label="Item condition" className="grid grid-cols-2 gap-2">
          {ALL_CONDITIONS.map((condition) => {
            const isSelected = selectedCondition === condition;
            const isDisabled = !supportedConditions.has(condition) || isSubmitting;
            return (
              <button
                key={condition}
                type="button"
                role="radio"
                aria-checked={isSelected}
                disabled={isDisabled}
                onClick={() => onChangeCondition(condition)}
                className={`wv-pressable flex min-h-[46px] items-center justify-center gap-1.5 rounded-full border px-4 text-[14px] font-medium ${
                  isSelected
                    ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--canvas)]"
                    : "border-[var(--border)] bg-[var(--canvas)] text-[var(--ink)]"
                } disabled:cursor-not-allowed disabled:opacity-35`}
              >
                {isSelected && <Check className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />}
                {CONDITION_LABELS[condition]}
              </button>
            );
          })}
        </div>
      </section>

      {/* Hazard Flags — only render when relevant to the selected item */}
      {hazardOptions.length > 0 && (
        <section className="wv-stagger space-y-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono-tabular text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--muted)]">
            Visible Hazards
          </span>
          {lockedHazards.length > 0 && (
            <span className="font-mono-tabular inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.06em] text-[var(--danger)]">
              <Lock className="h-3 w-3" strokeWidth={1.6} aria-hidden="true" />
              Detected locked
            </span>
          )}
        </div>

        <p className="text-[13px] text-[var(--muted)]">
          Add any damage or hazard you can see. Detected hazards stay locked for safety; rescan to
          reset.
        </p>

        <div className="flex flex-wrap gap-2">
          {hazardOptions.map((flag) => {
            const isLocked = lockedSet.has(flag);
            const isActive = isLocked || addedSet.has(flag);
            return (
              <button
                key={flag}
                type="button"
                aria-pressed={isActive}
                disabled={isLocked || isSubmitting}
                onClick={() => onToggleHazard(flag)}
                className={`wv-pressable inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium ${
                  isActive
                    ? "border-[var(--danger-border)] bg-[var(--danger-surface)] text-[var(--danger)]"
                    : "border-[var(--border)] bg-[var(--canvas)] text-[var(--ink)]"
                } ${isLocked ? "cursor-not-allowed" : ""}`}
              >
                {isLocked ? (
                  <Lock className="h-3.5 w-3.5 shrink-0" strokeWidth={1.6} aria-hidden="true" />
                ) : isActive ? (
                  <ShieldAlert
                    className="h-3.5 w-3.5 shrink-0"
                    strokeWidth={1.6}
                    aria-hidden="true"
                  />
                ) : null}
                <span>{formatTokenLabel(flag)}</span>
              </button>
            );
          })}
        </div>
        </section>
      )}

      {/* Submit Error */}
      {submitError && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-surface)] p-3.5 text-[13px] text-[var(--danger)]"
        >
          {submitError}
        </div>
      )}

      {/* Primary CTA */}
      <div className="wv-stagger pt-1">
        <button
          type="button"
          disabled={!selectedItem || isSubmitting}
          onClick={onSubmit}
          className="wv-pressable flex h-[52px] w-full items-center justify-center rounded-full bg-[var(--accent)] px-6 text-[15px] font-semibold text-[var(--on-primary)] disabled:cursor-not-allowed disabled:opacity-45"
        >
          {isSubmitting ? "Calculating Best Action..." : "Get Recommended Plan"}
        </button>
      </div>
    </div>
  );
}
