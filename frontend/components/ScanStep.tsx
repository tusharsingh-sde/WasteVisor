"use client";

import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { AlertCircle, Camera, ImagePlus, RefreshCw, SlidersHorizontal, WifiOff, X } from "lucide-react";
import { resolveSampleImageUrl } from "@/lib/api";
import type { DemoSample } from "@/lib/types";

interface ScanStepProps {
  samples: DemoSample[];
  samplesLoading: boolean;
  samplesError: string | null;
  onRetrySamples: () => void;
  isIdentifying: boolean;
  identifyingLabel: string | null;
  previewUrl: string | null;
  errorMessage: string | null;
  isOffline: boolean;
  onSelectFile: (file: File) => void;
  onSelectSample: (sample: DemoSample) => void;
  onCancelIdentify: () => void;
  onRetryLast: () => void;
  hasRetryTarget: boolean;
  onManualEntry: () => void;
}

export function ScanStep({
  samples,
  samplesLoading,
  samplesError,
  onRetrySamples,
  isIdentifying,
  identifyingLabel,
  previewUrl,
  errorMessage,
  isOffline,
  onSelectFile,
  onSelectSample,
  onCancelIdentify,
  onRetryLast,
  hasRetryTarget,
  onManualEntry,
}: ScanStepProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const scanlineRef = useRef<HTMLDivElement>(null);
  const reticleRef = useRef<HTMLDivElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  // Optical scan reticle motion: scanline sweep + subtle corner lock-in while pending
  useGSAP(
    () => {
      if (!isIdentifying || !scanlineRef.current || !reticleRef.current) {
        return;
      }
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          reticleRef.current,
          { scale: 1.035, opacity: 0.75 },
          { scale: 1, opacity: 1, duration: 0.36, ease: "expo.out" },
        );
        gsap.fromTo(
          scanlineRef.current,
          { yPercent: -100, opacity: 0.9 },
          {
            yPercent: 950,
            opacity: 0.9,
            duration: 1.45,
            ease: "power2.inOut",
            repeat: -1,
            yoyo: true,
          },
        );
      });
      return () => mm.revert();
    },
    { scope: containerRef, dependencies: [isIdentifying] },
  );

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) {
      onSelectFile(file);
    }
  }

  return (
    <div ref={containerRef} className="space-y-6">
      {/* Editorial Header */}
      <section className="wv-stagger space-y-1.5 pt-1">
        <h1 className="text-[28px] font-bold leading-[1.2] tracking-[-0.025em] text-[var(--ink)]">
          Know before you throw.
        </h1>
        <p className="text-[15px] leading-[1.45] text-[var(--muted)]">
          Scan a household item for deterministic reuse, resale, repair, compost, or safe disposal
          guidance.
        </p>
      </section>

      {/* Offline Notice */}
      {isOffline && (
        <div
          role="status"
          className="wv-stagger flex items-start gap-3 rounded-xl border border-[var(--warning-border)] bg-[var(--warning-surface)] p-3.5 text-[13px] text-[var(--warning)]"
        >
          <WifiOff className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.6} aria-hidden="true" />
          <p>
            You are offline. Image identification needs an internet connection. Reconnect to scan a
            photo.
          </p>
        </div>
      )}

      {/* Primary Optical Viewfinder Card */}
      <section className="wv-stagger rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="relative flex min-h-[236px] flex-col items-center justify-center overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--canvas)] p-5 text-center">
          {/* Background preview while identifying */}
          {previewUrl && isIdentifying && (
            <img
              src={previewUrl}
              alt="Item being identified"
              className="absolute inset-0 h-full w-full object-cover opacity-30"
            />
          )}

          {/* 4-corner calibrated optical reticle */}
          <div
            ref={reticleRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-4"
          >
            <span className="absolute left-0 top-0 h-5 w-5 rounded-tl-md border-l-2 border-t-2 border-[var(--ink)] opacity-45" />
            <span className="absolute right-0 top-0 h-5 w-5 rounded-tr-md border-r-2 border-t-2 border-[var(--ink)] opacity-45" />
            <span className="absolute bottom-0 left-0 h-5 w-5 rounded-bl-md border-b-2 border-l-2 border-[var(--ink)] opacity-45" />
            <span className="absolute bottom-0 right-0 h-5 w-5 rounded-br-md border-b-2 border-r-2 border-[var(--ink)] opacity-45" />
          </div>

          {/* Animated vertical scanline while pending */}
          {isIdentifying && (
            <div
              ref={scanlineRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-4 top-4 h-0.5 bg-[var(--accent)]"
            />
          )}

          {isIdentifying ? (
            <div role="status" aria-live="polite" className="relative z-10 space-y-3">
              <p className="font-mono-tabular text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--accent)]">
                IDENTIFYING ITEM
              </p>
              <p className="text-[15px] font-medium text-[var(--ink)]">
                {identifyingLabel || "Analyzing material, condition, and visible hazards..."}
              </p>
              <button
                type="button"
                onClick={onCancelIdentify}
                className="wv-pressable inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 text-[13px] font-medium text-[var(--ink)]"
              >
                <X className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                Cancel
              </button>
            </div>
          ) : (
            <div className="relative z-10 flex flex-col items-center gap-2.5">
              <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)]">
                <Camera className="h-5 w-5" strokeWidth={1.6} aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <p className="text-[15px] font-semibold text-[var(--ink)]">
                  Frame one item clearly
                </p>
                <p className="font-mono-tabular text-[11px] uppercase tracking-[0.06em] text-[var(--muted)]">
                  JPEG · PNG · WebP · Max 5 MB
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Hidden dual file inputs: camera (capture="environment") + gallery */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          onChange={handleFileChange}
          className="sr-only"
          aria-label="Take a photo with camera"
        />
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleFileChange}
          className="sr-only"
          aria-label="Choose a photo from gallery"
        />

        {/* Primary & Secondary Actions */}
        <div className="mt-4 space-y-2.5">
          <button
            type="button"
            disabled={isIdentifying || isOffline}
            onClick={() => cameraInputRef.current?.click()}
            className="wv-pressable flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-5 text-[15px] font-semibold text-[var(--on-primary)] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Camera className="h-[18px] w-[18px]" strokeWidth={1.6} aria-hidden="true" />
            Take Photo
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={isIdentifying || isOffline}
              onClick={() => galleryInputRef.current?.click()}
              className="wv-pressable flex min-h-[46px] items-center justify-center gap-2 rounded-full border border-[var(--border)] bg-[var(--canvas)] px-4 text-[14px] font-medium text-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <ImagePlus className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
              Gallery
            </button>

            <button
              type="button"
              disabled={isIdentifying}
              onClick={onManualEntry}
              className="wv-pressable flex min-h-[46px] items-center justify-center gap-2 rounded-full border border-[var(--border)] bg-[var(--canvas)] px-4 text-[14px] font-medium text-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <SlidersHorizontal className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
              Select Manually
            </button>
          </div>
        </div>
      </section>

      {/* Identification Error Card */}
      {errorMessage && (
        <section
          role="alert"
          className="wv-stagger space-y-3 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-surface)] p-4"
        >
          <div className="flex items-start gap-2.5 text-[var(--danger)]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.6} aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-mono-tabular text-[11px] font-medium uppercase tracking-[0.08em]">
                Identification Failed
              </p>
              <p className="text-[14px] leading-snug text-[var(--ink)]">{errorMessage}</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {hasRetryTarget && (
              <button
                type="button"
                disabled={isIdentifying}
                onClick={onRetryLast}
                className="wv-pressable inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[var(--ink)] px-4 text-[13px] font-medium text-[var(--canvas)] disabled:opacity-45"
              >
                <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                Retry
              </button>
            )}
            <button
              type="button"
              disabled={isIdentifying}
              onClick={onManualEntry}
              className="wv-pressable inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 text-[13px] font-medium text-[var(--ink)]"
            >
              Select Manually
            </button>
          </div>
        </section>
      )}

      {/* Demo Samples Strip */}
      <section className="wv-stagger space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-mono-tabular text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--muted)]">
            Try a sample
          </h2>
          {samplesError && (
            <button
              type="button"
              onClick={onRetrySamples}
              className="font-mono-tabular inline-flex min-h-[36px] items-center gap-1 text-[11px] uppercase tracking-[0.06em] text-[var(--accent)]"
            >
              <RefreshCw className="h-3 w-3" strokeWidth={1.6} aria-hidden="true" />
              Retry
            </button>
          )}
        </div>

        {samplesLoading ? (
          <div className="grid grid-cols-3 gap-2.5" aria-label="Loading demo samples">
            {[0, 1, 2].map((slot) => (
              <div
                key={slot}
                className="h-[126px] rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2"
              >
                <div className="h-[76px] w-full rounded-xl bg-[var(--canvas)]" />
                <div className="mt-2 h-3 w-4/5 rounded bg-[var(--canvas)]" />
              </div>
            ))}
          </div>
        ) : samplesError ? (
          <div
            role="alert"
            className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 text-[13px] text-[var(--muted)]"
          >
            {samplesError}
          </div>
        ) : samples.length === 0 ? (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 text-[13px] text-[var(--muted)]">
            No demo samples available from the server.
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2.5">
            {samples.map((sample) => (
              <button
                key={sample.id}
                type="button"
                disabled={isIdentifying || isOffline}
                onClick={() => onSelectSample(sample)}
                className="wv-pressable group flex flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2 text-left hover:border-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-[var(--canvas)]">
                  <img
                    src={resolveSampleImageUrl(sample.image_url)}
                    alt={sample.label}
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                </div>
                <span className="mt-2 line-clamp-2 text-[12px] font-medium leading-tight text-[var(--ink)]">
                  {sample.label}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
