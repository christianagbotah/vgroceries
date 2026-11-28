# Flutterwave adapter port (inactive)

Historical PR #135 contained an adapter on an older POS branch, not current main. This targeted port preserves current global GHS payment contracts and existing Ghana Hubtel runtime. It does not register a provider or change deployment configuration.

- Hosted v3 checkout fixed HTTPS provider endpoints; no outbound redirects. Validated return and hosted URLs. Pre-request invalid input is rejected; all untrusted/malformed/error results after sending initiation are uncertain, not definitive rejection.
- Webhook mode explicit: v3 secret hash or HMAC only, no fallback/downgrade. Authenticated callback is admission only, independently verify by tx_ref. Transaction IDs are not event IDs.
- Stable tx_ref across initiation/lookup, exact minor-unit amount and GHS; failed individual hosted attempts do not prove reusable link finality. Use original payment outcome authority.
- Fake-gateway tests only. No merchant keys, provider calls, financial writes or activation. Existing global provider registry and currency contracts prevent safe cross-market activation. Branch-bound merchant routing, currency snapshots, callback identity, refunds, provider test-mode verification and reconciliation remain necessary.

Official references (reviewed 2026-11-28):
https://developer.flutterwave.com/v3.0.0/reference/checkout
https://developer.flutterwave.com/v3.0.0/docs/webhooks
https://developer.flutterwave.com/api/transactions/verify-transaction-with-tx-ref
https://developer.flutterwave.com/docs/transaction-verification
