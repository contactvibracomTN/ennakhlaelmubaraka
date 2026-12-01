/**
 * Single definition of the browser-only consent store.
 *
 * The banner writes it, every other client module reads it. Keeping the key
 * and the change event here avoids drift between copies of the literal string
 * (the previous version had the key duplicated in the banner only, which made
 * consent-aware features easy to get wrong).
 */
export const CONSENT_STORAGE_KEY = "nakhla.consent.v1";
export const CONSENT_CHANGE_EVENT = "nakhla:consent-change";

export type ConsentChoice = "accepted" | "rejected";

export function readConsent(): ConsentChoice | null {
  if (typeof window === "undefined") return null;
  try {
    const value = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    return value === "accepted" || value === "rejected" ? value : null;
  } catch {
    return null;
  }
}

export function hasAnalyticsConsent(): boolean {
  return readConsent() === "accepted";
}

export function subscribeConsent(callback: () => void): () => void {
  window.addEventListener("storage", callback);
  window.addEventListener(CONSENT_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(CONSENT_CHANGE_EVENT, callback);
  };
}

export function getConsentSnapshot(): ConsentChoice | null {
  return readConsent();
}

/** Server render never knows the visitor's choice; analytics stays off. */
export function getServerConsentSnapshot(): null {
  return null;
}

export function persistConsent(choice: ConsentChoice): void {
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, choice);
  } catch {
    // A private browser may block storage; the choice still applies in memory.
  }
  window.dispatchEvent(new Event(CONSENT_CHANGE_EVENT));
}
