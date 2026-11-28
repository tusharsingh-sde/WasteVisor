"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ConfirmStep } from "@/components/ConfirmStep";
import { ActionGuideStep, PlanOptionsStep } from "@/components/PlanStep";
import { ScanStep } from "@/components/ScanStep";
import {
  ApiError,
  completeAction,
  fetchActionGuide,
  fetchCatalogItems,
  fetchDemoSamples,
  identifyDemoSample,
  identifyPhoto,
  recommendActions,
} from "@/lib/api";
import { formatTokenLabel } from "@/lib/format";
import { ImagePreparationError, prepareUploadImage } from "@/lib/image";
import type {
  ActionType,
  CatalogItem,
  CompleteActionResponse,
  Condition,
  DemoSample,
  GuideResponse,
  Identification,
  RecommendationResult,
  RecommendedAction,
} from "@/lib/types";

type Step = "scan" | "confirm" | "options" | "guide";

type RetryTarget =
  | { kind: "file"; file: File }
  | { kind: "sample"; sample: DemoSample }
  | null;

export function ScanFlow() {
  const stageRef = useRef<HTMLDivElement>(null);
  const identifyAbortRef = useRef<AbortController | null>(null);
  const recommendAbortRef = useRef<AbortController | null>(null);
  const guideAbortRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);
  const guideSeqRef = useRef(0);
  const previewUrlRef = useRef<string | null>(null);

  const [step, setStep] = useState<Step>("scan");
  const [isOffline, setIsOffline] = useState(false);

  // Catalog & Demo Samples
  const [samples, setSamples] = useState<DemoSample[]>([]);
  const [samplesLoading, setSamplesLoading] = useState(true);
  const [samplesError, setSamplesError] = useState<string | null>(null);

  const [catalogItems, setCatalogItems] = useState<CatalogItem[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  // Identify state
  const [isIdentifying, setIsIdentifying] = useState(false);
  const [identifyingLabel, setIdentifyingLabel] = useState<string | null>(null);
  const [identifyError, setIdentifyError] = useState<string | null>(null);
  const [retryTarget, setRetryTarget] = useState<RetryTarget>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [identification, setIdentification] = useState<Identification | null>(null);

  // Confirm state
  const [selectedItem, setSelectedItem] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedCondition, setSelectedCondition] = useState<Condition>("unknown");
  const [lockedHazards, setLockedHazards] = useState<string[]>([]);
  const [addedHazards, setAddedHazards] = useState<string[]>([]);

  // Plan & Guide & Complete state
  const [isRecommending, setIsRecommending] = useState(false);
  const [recommendError, setRecommendError] = useState<string | null>(null);
  const [plan, setPlan] = useState<RecommendationResult | null>(null);
  const [selectedAction, setSelectedAction] = useState<RecommendedAction | null>(null);
  const [guide, setGuide] = useState<GuideResponse | null>(null);
  const [guideLoading, setGuideLoading] = useState(false);
  const [guideError, setGuideError] = useState<string | null>(null);
  const [completingAction, setCompletingAction] = useState<ActionType | null>(null);
  const [completedReceipt, setCompletedReceipt] = useState<CompleteActionResponse | null>(null);
  const [completeError, setCompleteError] = useState<string | null>(null);

  const replacePreviewUrl = useCallback((nextUrl: string | null) => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
    }
    previewUrlRef.current = nextUrl;
    setPreviewUrl(nextUrl);
  }, []);

  // Revoke object URL & abort pending requests on unmount
  useEffect(() => {
    return () => {
      identifyAbortRef.current?.abort();
      recommendAbortRef.current?.abort();
      guideAbortRef.current?.abort();
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, []);

  // Track online/offline
  useEffect(() => {
    setIsOffline(!navigator.onLine);
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  // Sync device Back button with Scan -> Confirm -> Options -> Guide steps
  const navigateStep = useCallback((nextStep: Step, pushHistory = true) => {
    setStep(nextStep);
    if (pushHistory && typeof window !== "undefined") {
      window.history.pushState({ wvStep: nextStep }, "");
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.history.replaceState({ wvStep: "scan" }, "");
    const onPopState = (event: PopStateEvent) => {
      const state = event.state as { wvStep?: Step } | null;
      const target = state?.wvStep ?? "scan";
      if ((target === "options" || target === "guide") && !plan) {
        setStep("scan");
        return;
      }
      if (target === "guide" && !selectedAction) {
        setStep("options");
        return;
      }
      setStep(target);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [plan, selectedAction]);

  // Stage transition choreography (y: 12 -> 0, opacity: 0 -> 1, duration 0.36, stagger 0.045)
  useGSAP(
    () => {
      if (!stageRef.current) return;
      const targets = stageRef.current.querySelectorAll(".wv-stagger");
      if (targets.length === 0) return;

      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          targets,
          { y: 12, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.36,
            stagger: 0.045,
            ease: "power3.out",
            clearProps: "transform,opacity",
          },
        );
      });
      return () => mm.revert();
    },
    { scope: stageRef, dependencies: [step] },
  );

  // Load demo samples
  const loadSamples = useCallback(async () => {
    setSamplesLoading(true);
    setSamplesError(null);
    try {
      const data = await fetchDemoSamples();
      setSamples(data.samples);
    } catch (err) {
      setSamplesError(err instanceof Error ? err.message : "Could not load demo samples.");
    } finally {
      setSamplesLoading(false);
    }
  }, []);

  // Load catalog items
  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const data = await fetchCatalogItems();
      setCatalogItems(data.items);
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : "Could not load supported items.");
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSamples();
    void loadCatalog();
  }, [loadSamples, loadCatalog]);

  const resetToScan = useCallback(() => {
    identifyAbortRef.current?.abort();
    recommendAbortRef.current?.abort();
    guideAbortRef.current?.abort();
    replacePreviewUrl(null);
    setIdentification(null);
    setSelectedItem("");
    setSelectedCategory(null);
    setSelectedCondition("unknown");
    setLockedHazards([]);
    setAddedHazards([]);
    setPlan(null);
    setSelectedAction(null);
    setGuide(null);
    setGuideError(null);
    setGuideLoading(false);
    setCompletedReceipt(null);
    setCompleteError(null);
    setRecommendError(null);
    setIdentifyError(null);
    navigateStep("scan");
  }, [navigateStep, replacePreviewUrl]);

  const applyIdentification = useCallback(
    (result: Identification) => {
      const matchingCatalog = catalogItems.find((item) => item.id === result.item) ?? null;
      setIdentification(result);
      setSelectedItem(result.item);
      setSelectedCategory(matchingCatalog ? matchingCatalog.category : result.category);
      setSelectedCondition(result.condition);
      setLockedHazards([...result.hazard_flags]);
      setAddedHazards([]);
      setPlan(null);
      setSelectedAction(null);
      setCompletedReceipt(null);
      setCompleteError(null);
      setRecommendError(null);
      navigateStep("confirm");
    },
    [catalogItems, navigateStep],
  );

  const handleSelectFile = useCallback(
    async (file: File) => {
      identifyAbortRef.current?.abort();
      const controller = new AbortController();
      identifyAbortRef.current = controller;
      const seq = ++requestSeqRef.current;

      setRetryTarget({ kind: "file", file });
      setIdentifyError(null);
      setIsIdentifying(true);
      setIdentifyingLabel("Optimizing photo...");

      try {
        const prepared = await prepareUploadImage(file);
        if (seq !== requestSeqRef.current) return;

        replacePreviewUrl(URL.createObjectURL(prepared));
        setIdentifyingLabel("Identifying material, condition, and visible hazards...");

        const response = await identifyPhoto(prepared, prepared.name, {
          signal: controller.signal,
        });
        if (seq !== requestSeqRef.current) return;

        applyIdentification(response.identification);
      } catch (err) {
        if (seq !== requestSeqRef.current) return;
        if (err instanceof ApiError && err.code === "aborted") {
          return;
        }
        if (err instanceof ImagePreparationError || err instanceof ApiError) {
          setIdentifyError(err.message);
        } else {
          setIdentifyError("Could not identify the selected photo. Please try again.");
        }
      } finally {
        if (seq === requestSeqRef.current) {
          setIsIdentifying(false);
          setIdentifyingLabel(null);
        }
      }
    },
    [applyIdentification, replacePreviewUrl],
  );

  const handleSelectSample = useCallback(
    async (sample: DemoSample) => {
      identifyAbortRef.current?.abort();
      const controller = new AbortController();
      identifyAbortRef.current = controller;
      const seq = ++requestSeqRef.current;

      setRetryTarget({ kind: "sample", sample });
      setIdentifyError(null);
      setIsIdentifying(true);
      setIdentifyingLabel(`Loading sample: ${sample.label}...`);

      try {
        const { result, blob } = await identifyDemoSample(sample, controller.signal);
        if (seq !== requestSeqRef.current) return;

        replacePreviewUrl(URL.createObjectURL(blob));
        applyIdentification(result.identification);
      } catch (err) {
        if (seq !== requestSeqRef.current) return;
        if (err instanceof ApiError && err.code === "aborted") {
          return;
        }
        setIdentifyError(
          err instanceof Error ? err.message : "Could not run the selected demo sample.",
        );
      } finally {
        if (seq === requestSeqRef.current) {
          setIsIdentifying(false);
          setIdentifyingLabel(null);
        }
      }
    },
    [applyIdentification, replacePreviewUrl],
  );

  const handleCancelIdentify = useCallback(() => {
    identifyAbortRef.current?.abort();
    requestSeqRef.current += 1;
    setIsIdentifying(false);
    setIdentifyingLabel(null);
  }, []);

  const handleRetryLast = useCallback(() => {
    if (!retryTarget) return;
    if (retryTarget.kind === "file") {
      void handleSelectFile(retryTarget.file);
    } else {
      void handleSelectSample(retryTarget.sample);
    }
  }, [handleSelectFile, handleSelectSample, retryTarget]);

  const handleManualEntry = useCallback(() => {
    replacePreviewUrl(null);
    setIdentification(null);
    setSelectedItem("");
    setSelectedCategory(null);
    setSelectedCondition("unknown");
    setLockedHazards([]);
    setAddedHazards([]);
    setPlan(null);
    setSelectedAction(null);
    setGuide(null);
    setGuideError(null);
    setGuideLoading(false);
    setCompletedReceipt(null);
    setRecommendError(null);
    navigateStep("confirm");
  }, [navigateStep, replacePreviewUrl]);

  // Changing item, condition, or hazards invalidates any old plan
  const discardOldPlan = useCallback(() => {
    recommendAbortRef.current?.abort();
    guideAbortRef.current?.abort();
    setPlan(null);
    setSelectedAction(null);
    setGuide(null);
    setGuideError(null);
    setGuideLoading(false);
    setCompletedReceipt(null);
    setCompleteError(null);
    setRecommendError(null);
  }, []);

  const handleChangeItem = useCallback(
    (itemId: string) => {
      discardOldPlan();
      setSelectedItem(itemId);
      const match = catalogItems.find((item) => item.id === itemId) ?? null;
      if (match) {
        setSelectedCategory(match.category);
        if (!match.conditions.includes(selectedCondition)) {
          setSelectedCondition(match.conditions[0] ?? "unknown");
        }
      } else if (identification && identification.item === itemId) {
        setSelectedCategory(identification.category);
      } else {
        setSelectedCategory(null);
      }
    },
    [catalogItems, discardOldPlan, identification, selectedCondition],
  );

  const handleChangeCondition = useCallback(
    (condition: Condition) => {
      discardOldPlan();
      setSelectedCondition(condition);
    },
    [discardOldPlan],
  );

  const handleToggleHazard = useCallback(
    (hazard: string) => {
      if (lockedHazards.includes(hazard)) return;
      discardOldPlan();
      setAddedHazards((prev) =>
        prev.includes(hazard) ? prev.filter((item) => item !== hazard) : [...prev, hazard],
      );
    },
    [discardOldPlan, lockedHazards],
  );

  const combinedHazards = Array.from(new Set([...lockedHazards, ...addedHazards]));

  const handleRequestPlan = useCallback(async () => {
    if (!selectedItem) return;
    recommendAbortRef.current?.abort();
    const controller = new AbortController();
    recommendAbortRef.current = controller;
    const seq = ++requestSeqRef.current;

    setIsRecommending(true);
    setRecommendError(null);

    try {
      const result = await recommendActions(
        {
          item: selectedItem,
          condition: selectedCondition,
          hazard_flags: combinedHazards,
          category: selectedCategory,
        },
        controller.signal,
      );
      if (seq !== requestSeqRef.current) return;

      setPlan(result);
      setSelectedAction(null);
      setCompletedReceipt(null);
      setCompleteError(null);
      navigateStep("options");
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      if (err instanceof ApiError && err.code === "aborted") {
        return;
      }
      setRecommendError(
        err instanceof Error ? err.message : "Could not generate a recommendation plan.",
      );
    } finally {
      if (seq === requestSeqRef.current) {
        setIsRecommending(false);
      }
    }
  }, [combinedHazards, navigateStep, selectedCategory, selectedCondition, selectedItem]);

  const loadGuideForAction = useCallback(
    async (action: RecommendedAction) => {
      if (!plan) return;
      guideAbortRef.current?.abort();
      const controller = new AbortController();
      guideAbortRef.current = controller;
      const seq = ++guideSeqRef.current;

      setGuide(null);
      setGuideError(null);
      setGuideLoading(true);

      try {
        const result = await fetchActionGuide(
          {
            item: plan.item,
            condition: plan.condition,
            action_type: action.action_type,
            hazard_flags: combinedHazards,
            category: selectedCategory,
          },
          controller.signal,
        );
        if (seq !== guideSeqRef.current) return;
        setGuide(result);
      } catch (err) {
        if (seq !== guideSeqRef.current) return;
        if (err instanceof ApiError && err.code === "aborted") {
          return;
        }
        setGuideError(
          err instanceof Error ? err.message : "Could not load tailored guide.",
        );
      } finally {
        if (seq === guideSeqRef.current) {
          setGuideLoading(false);
        }
      }
    },
    [combinedHazards, plan, selectedCategory],
  );

  const handleSelectAction = useCallback(
    (action: RecommendedAction) => {
      setSelectedAction(action);
      setCompleteError(null);
      navigateStep("guide");
      void loadGuideForAction(action);
    },
    [loadGuideForAction, navigateStep],
  );

  const handleCompleteAction = useCallback(
    async (action: RecommendedAction, recoveredValueInr?: number) => {
      if (!plan || completedReceipt || completingAction) return;
      setCompletingAction(action.action_type);
      setCompleteError(null);

      try {
        const payload = {
          item: plan.item,
          condition: plan.condition,
          action_type: action.action_type,
          hazard_flags: combinedHazards,
          ...(recoveredValueInr !== undefined ? { recovered_value_inr: recoveredValueInr } : {}),
        };
        const receipt = await completeAction(payload);
        setCompletedReceipt(receipt);
      } catch (err) {
        setCompleteError(
          err instanceof Error ? err.message : "Could not log this completed action.",
        );
      } finally {
        setCompletingAction(null);
      }
    },
    [combinedHazards, completedReceipt, completingAction, plan],
  );

  const selectedCatalogItem = catalogItems.find((item) => item.id === selectedItem) ?? null;
  const itemDisplayName =
    selectedCatalogItem?.display_name || formatTokenLabel(plan?.item || selectedItem || "item");

  return (
    <div ref={stageRef}>
      {step === "scan" && (
        <ScanStep
          samples={samples}
          samplesLoading={samplesLoading}
          samplesError={samplesError}
          onRetrySamples={() => void loadSamples()}
          isIdentifying={isIdentifying}
          identifyingLabel={identifyingLabel}
          previewUrl={previewUrl}
          errorMessage={identifyError}
          isOffline={isOffline}
          onSelectFile={(file) => void handleSelectFile(file)}
          onSelectSample={(sample) => void handleSelectSample(sample)}
          onCancelIdentify={handleCancelIdentify}
          onRetryLast={handleRetryLast}
          hasRetryTarget={retryTarget !== null}
          onManualEntry={handleManualEntry}
        />
      )}

      {step === "confirm" && (
        <ConfirmStep
          identification={identification}
          previewUrl={previewUrl}
          catalogItems={catalogItems}
          catalogLoading={catalogLoading}
          catalogError={catalogError}
          onRetryCatalog={() => void loadCatalog()}
          selectedItem={selectedItem}
          selectedCondition={selectedCondition}
          lockedHazards={lockedHazards}
          addedHazards={addedHazards}
          isSubmitting={isRecommending}
          submitError={recommendError}
          onBack={resetToScan}
          onChangeItem={handleChangeItem}
          onChangeCondition={handleChangeCondition}
          onToggleHazard={handleToggleHazard}
          onSubmit={() => void handleRequestPlan()}
        />
      )}

      {step === "options" && plan && (
        <PlanOptionsStep
          plan={plan}
          itemDisplayName={itemDisplayName}
          selectedHazards={combinedHazards}
          onBackToConfirm={() => navigateStep("confirm")}
          onSelectAction={handleSelectAction}
        />
      )}

      {step === "guide" && plan && selectedAction && (
        <ActionGuideStep
          plan={plan}
          action={selectedAction}
          itemDisplayName={itemDisplayName}
          isCatalogItem={selectedCatalogItem !== null}
          selectedHazards={combinedHazards}
          guide={guide}
          guideLoading={guideLoading}
          guideError={guideError}
          onRetryGuide={() => {
            if (selectedAction) void loadGuideForAction(selectedAction);
          }}
          completingAction={completingAction}
          completedReceipt={completedReceipt}
          completeError={completeError}
          onBackToOptions={() => navigateStep("options")}
          onScanAnother={resetToScan}
          onCompleteAction={(action, value) => void handleCompleteAction(action, value)}
        />
      )}
    </div>
  );
}
