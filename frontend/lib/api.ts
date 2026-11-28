import { authClient } from "@/lib/auth/client";
import { getSessionId } from "@/lib/session";
import type {
  ClaimSessionResponse,
  CompleteActionRequest,
  CompleteActionResponse,
  DemoSample,
  DemoSamplesResponse,
  GuideRequest,
  GuideResponse,
  HistoryResponse,
  IdentifyResponse,
  ImpactResponse,
  ItemsResponse,
  RecommendationResult,
  RecommendRequest,
} from "@/lib/types";

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

const DEFAULT_TIMEOUT_MS = 20_000;
const IDENTIFY_TIMEOUT_MS = 35_000;

export class ApiError extends Error {
  readonly status: number | null;
  readonly code: string;

  constructor(message: string, status: number | null, code: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

function extractServerMessage(payload: unknown): { message: string | null; code: string | null } {
  if (!payload || typeof payload !== "object") {
    return { message: null, code: null };
  }
  const record = payload as Record<string, unknown>;

  if (record.error && typeof record.error === "object") {
    const errObj = record.error as Record<string, unknown>;
    const msg = typeof errObj.message === "string" ? errObj.message : null;
    const code = typeof errObj.code === "string" ? errObj.code : null;
    if (msg) return { message: msg, code };
  }

  if (typeof record.detail === "string") {
    return { message: record.detail, code: null };
  }

  if (Array.isArray(record.detail)) {
    const joined = record.detail
      .map((entry) => {
        if (entry && typeof entry === "object" && "msg" in entry) {
          const msg = (entry as Record<string, unknown>).msg;
          return typeof msg === "string" ? msg : "";
        }
        return typeof entry === "string" ? entry : "";
      })
      .filter(Boolean)
      .join("; ");
    if (joined) return { message: joined, code: "validation_error" };
  }

  return { message: null, code: null };
}

function friendlyStatusMessage(status: number, serverMessage: string | null): string {
  switch (status) {
    case 400:
      return serverMessage || "The request could not be processed. Check the image or fields and try again.";
    case 413:
      return "This image exceeds the 5 MB upload limit. Please try a smaller photo.";
    case 415:
      return "Unsupported image format. Please use a JPEG, PNG, or WebP photo.";
    case 422:
      return serverMessage || "The selected combination could not be validated. Please review your selections.";
    case 429:
      return "Too many requests right now. Wait a moment and try again.";
    default:
      if (status >= 500) {
        return "WasteVisor's server ran into an issue. Please try again in a moment.";
      }
      return serverMessage || `Request failed with status ${status}.`;
  }
}

interface FetchOptions {
  method?: "GET" | "POST" | "DELETE";
  body?: BodyInit;
  headers?: Record<string, string>;
  includeSession?: boolean;
  timeoutMs?: number;
  signal?: AbortSignal;
}

async function requestJson<T>(path: string, options: FetchOptions = {}): Promise<T> {
  const {
    method = "GET",
    body,
    headers = {},
    includeSession = false,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    signal,
  } = options;

  if (typeof navigator !== "undefined" && !navigator.onLine) {
    throw new ApiError(
      "You appear to be offline. Connect to the internet and try again.",
      null,
      "offline",
    );
  }

  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      clearTimeout(timer);
      throw new ApiError("Request was cancelled.", null, "aborted");
    }
    signal.addEventListener("abort", onExternalAbort, { once: true });
  }

  const finalHeaders: Record<string, string> = { ...headers };
  if (includeSession) {
    if (typeof window !== "undefined") {
      try {
        const tokenRes = await authClient.token().catch(() => null);
        if (tokenRes && typeof tokenRes === "object" && "data" in tokenRes) {
          const payload = tokenRes as { data?: { token?: string } };
          if (payload.data?.token) {
            finalHeaders["Authorization"] = `Bearer ${payload.data.token}`;
          }
        }
      } catch {
        // Guest mode fallback
      }
    }
    finalHeaders["X-Session-Id"] = getSessionId();
  }

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      body,
      headers: finalHeaders,
      signal: controller.signal,
    });

    if (!response.ok) {
      let parsed: unknown = null;
      try {
        parsed = await response.json();
      } catch {
        parsed = null;
      }
      const { message, code } = extractServerMessage(parsed);
      throw new ApiError(
        friendlyStatusMessage(response.status, message),
        response.status,
        code || `http_${response.status}`,
      );
    }

    if (response.status === 204) {
      return undefined as T;
    }

    return (await response.json()) as T;
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    if (err instanceof DOMException && err.name === "AbortError") {
      if (timedOut) {
        throw new ApiError(
          "The request timed out. Check your connection or backend status and retry.",
          null,
          "timeout",
        );
      }
      throw new ApiError("Request was cancelled.", null, "aborted");
    }
    throw new ApiError(
      "Could not reach the WasteVisor server. Make sure the backend is running and reachable.",
      null,
      "network_error",
    );
  } finally {
    clearTimeout(timer);
    if (signal) {
      signal.removeEventListener("abort", onExternalAbort);
    }
  }
}

export function resolveSampleImageUrl(imageUrl: string): string {
  if (imageUrl.startsWith("http://") || imageUrl.startsWith("https://")) {
    return imageUrl;
  }
  return `${API_BASE_URL}${imageUrl.startsWith("/") ? imageUrl : `/${imageUrl}`}`;
}

export async function fetchDemoSamples(signal?: AbortSignal): Promise<DemoSamplesResponse> {
  return requestJson<DemoSamplesResponse>("/api/demo/samples", { signal });
}

export async function fetchCatalogItems(signal?: AbortSignal): Promise<ItemsResponse> {
  return requestJson<ItemsResponse>("/api/items", { signal });
}

export async function identifyPhoto(
  image: Blob,
  filename: string,
  options?: { sampleId?: string; signal?: AbortSignal },
): Promise<IdentifyResponse> {
  const formData = new FormData();
  formData.append("image", image, filename);
  if (options?.sampleId) {
    formData.append("sample_id", options.sampleId);
  }
  return requestJson<IdentifyResponse>("/api/identify", {
    method: "POST",
    body: formData,
    timeoutMs: IDENTIFY_TIMEOUT_MS,
    signal: options?.signal,
  });
}

export async function identifyDemoSample(
  sample: DemoSample,
  signal?: AbortSignal,
): Promise<{ result: IdentifyResponse; blob: Blob }> {
  const imageUrl = resolveSampleImageUrl(sample.image_url);
  let response: Response;
  try {
    response = await fetch(imageUrl, { signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new ApiError("Request was cancelled.", null, "aborted");
    }
    throw new ApiError(
      "Could not fetch the sample image from the WasteVisor server.",
      null,
      "network_error",
    );
  }

  if (!response.ok) {
    throw new ApiError(
      `Sample image could not be loaded (HTTP ${response.status}).`,
      response.status,
      "sample_fetch_error",
    );
  }

  const blob = await response.blob();
  const filename = sample.image_url.split("/").pop() || `${sample.id}.jpg`;
  const result = await identifyPhoto(blob, filename, {
    sampleId: sample.id,
    signal,
  });
  return { result, blob };
}

export async function recommendActions(
  payload: RecommendRequest,
  signal?: AbortSignal,
): Promise<RecommendationResult> {
  return requestJson<RecommendationResult>("/api/recommend", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });
}

export async function completeAction(
  payload: CompleteActionRequest,
  signal?: AbortSignal,
): Promise<CompleteActionResponse> {
  return requestJson<CompleteActionResponse>("/api/actions/complete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    includeSession: true,
    signal,
  });
}

export async function fetchImpact(signal?: AbortSignal): Promise<ImpactResponse> {
  return requestJson<ImpactResponse>("/api/impact", {
    includeSession: true,
    signal,
  });
}

export async function fetchHistory(
  limit = 50,
  offset = 0,
  signal?: AbortSignal,
): Promise<HistoryResponse> {
  return requestJson<HistoryResponse>(`/api/history?limit=${limit}&offset=${offset}`, {
    includeSession: true,
    signal,
  });
}

export async function deleteHistoryEntry(actionId: string, signal?: AbortSignal): Promise<void> {
  return requestJson<void>(`/api/history/${encodeURIComponent(actionId)}`, {
    method: "DELETE",
    includeSession: true,
    signal,
  });
}

export async function fetchActionGuide(
  payload: GuideRequest,
  signal?: AbortSignal,
): Promise<GuideResponse> {
  return requestJson<GuideResponse>("/api/guide", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    timeoutMs: 12_000,
    signal,
  });
}

export async function claimGuestSession(
  sessionId?: string,
  signal?: AbortSignal,
): Promise<ClaimSessionResponse | null> {
  const sid = sessionId || getSessionId();
  try {
    return await requestJson<ClaimSessionResponse>("/api/auth/claim-session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session_id: sid }),
      includeSession: true,
      signal,
    });
  } catch {
    return null;
  }
}
