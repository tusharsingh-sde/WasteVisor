const SESSION_STORAGE_KEY = "wastevisor_session_id";
const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

let inMemorySessionId: string | null = null;

function generateUuidV4(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }

  // RFC 4122 version 4 & variant bits
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;

  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function getSessionId(): string {
  if (inMemorySessionId && UUID_V4_REGEX.test(inMemorySessionId)) {
    return inMemorySessionId;
  }

  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const existing = window.localStorage.getItem(SESSION_STORAGE_KEY);
      if (existing && UUID_V4_REGEX.test(existing)) {
        inMemorySessionId = existing;
        return existing;
      }
      const created = generateUuidV4();
      window.localStorage.setItem(SESSION_STORAGE_KEY, created);
      inMemorySessionId = created;
      return created;
    }
  } catch {
    // Private browsing or blocked storage — fall back to in-memory session
  }

  const fallback = generateUuidV4();
  inMemorySessionId = fallback;
  return fallback;
}
