import { ApiError } from "./adapters/types";

/** Exact fail-closed API challenge returned before guest checkout can mutate stock. */
export const FRESH_GUEST_CAPABILITY_MESSAGE =
  "A fresh guest checkout capability was issued. Retry with its CSRF token.";
export const RESTORED_GUEST_CSRF_MESSAGE =
  "The existing guest checkout security cookie was restored. Retry with its CSRF token.";

/**
 * The API issues a readable, scoped vg_guest_csrf cookie in addition to
 * its HttpOnly session cookie. Do not persist this token in localStorage,
 * sessionStorage, logs, request bodies or URLs.
 */
export function guestCheckoutCsrfFromCookie(cookieString: string): string | undefined {
  for (const entry of cookieString.split(";")) {
    const part = entry.trim();
    if (!part.startsWith("vg_guest_csrf=")) continue;
    const encoded = part.slice("vg_guest_csrf=".length);
    try {
      const token = decodeURIComponent(encoded);
      return /^[a-f0-9]{64}$/.test(token) ? token : undefined;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

export function readGuestCheckoutCsrfToken(): string | undefined {
  if (typeof document === "undefined") return undefined;
  try { return guestCheckoutCsrfFromCookie(document.cookie); }
  catch { return undefined; }
}

/**
 * A newly issued capability is a guaranteed pre-mutation 403, not an
 * ambiguous HTTP failure. Retry at most ONCE using the same operation,
 * original body and Idempotency-Key. All other failures propagate.
 */
export async function withFreshGuestCheckoutRetry<T>(
  placeOnce: () => Promise<T>,
  readNewGuestToken: () => string | undefined = readGuestCheckoutCsrfToken,
  allowNewGuestSessionRetry = true,
): Promise<T> {
  try {
    return await placeOnce();
  } catch (error) {
    if (!(error instanceof ApiError) ||
      error.code !== "FORBIDDEN" ||
      ![FRESH_GUEST_CAPABILITY_MESSAGE, RESTORED_GUEST_CSRF_MESSAGE].includes(error.message)) {
      throw error;
    }
    if (!allowNewGuestSessionRetry) {
      if (error.message === RESTORED_GUEST_CSRF_MESSAGE) {
        // A repaired cookie does not prove that an older ambiguous order
        // attempt belonged to this guest. Do not automatically submit it.
        throw new ApiError("FORBIDDEN", "Your guest security cookie was restored. Verify any earlier unresolved order with support before retrying in this tab.");
      }
      // The saved checkout key might have been used by an expired guest
      // session. A new guest actor scope could create a second order even
      // with the same key. Do not transparently resubmit.
      throw new ApiError(
        "FORBIDDEN",
        "Your guest session changed after an earlier checkout attempt. To avoid placing a duplicate order, verify the previous order with customer support before trying again.",
      );
    }
    if (!readNewGuestToken()) {
      throw new ApiError(
        "FORBIDDEN",
        "Guest checkout could not establish a secure session. Allow first-party cookies and try again.",
      );
    }
    // This first 403 was issued before checkout-command.service ran.
    // A second failure is surfaced directly, with NO further retries.
    return placeOnce();
  }
}


/**
 * Signed-in checkout needs the CSRF token belonging to the current
 * HttpOnly account cookie, not a stale per-tab token or guest cookie.
 * The caller must use the uncached authenticated GET /auth/me operation.
 * Never mint a session or silently switch the checkout principal here.
 */
export async function verifyCustomerCheckoutSession(
  expectedCustomerId: string,
  readSession: () => Promise<{ actor: { id: string; role: string }; csrfToken?: string }>,
): Promise<void> {
  const session = await readSession();
  if (!expectedCustomerId || session?.actor?.role !== "customer" ||
      session.actor.id !== expectedCustomerId ||
      typeof session.csrfToken !== "string" || !/^[a-f0-9]{64}$/.test(session.csrfToken)) {
    throw new ApiError("FORBIDDEN", "Your signed-in checkout session could not be verified.");
  }
}


/** A guest must not accidentally use a different signed-in browser identity.
 * Only an explicit unauthenticated session lookup permits clearing a stale
 * per-tab account CSRF token. Transport failures do not establish anonymity.
 */
export async function verifyGuestCheckoutSession(
  readSession: () => Promise<unknown>,
  clearAccountToken: () => void,
): Promise<void> {
  try {
    await readSession();
  } catch (error) {
    if (error instanceof ApiError && error.code === "UNAUTHENTICATED") {
      clearAccountToken();
      return;
    }
    throw error;
  }
  throw new ApiError("GUEST_SESSION_CONFLICT",
    "Guest checkout is selected, but this browser still has a signed-in session. Use a separate private browser window for guest checkout after verifying any earlier order, or return to your signed-in account.");
}
