/**
 * Compatibility encoding for a verified paid order's stock commitment.
 * Reservation readers currently require a non-null expiresAt and compare it
 * with wall-clock time. Use a reserved, representable UTC sentinel rather
 * than an expiring checkout timer. Only verified capture/explicit recovery
 * may issue this commitment. Cancellation releases it, handover consumes it.
 * This is not a lot expiry override: physical lot sellability still applies.
 */
export function paidStockCommitmentDeadline(): Date {
  return new Date("9999-12-31T23:59:59.999Z");
}
