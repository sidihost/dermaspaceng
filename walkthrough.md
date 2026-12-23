# Security Summary

**Reviewed Files**: 18
**Issues Resolved**: 10

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Cross-Feature Payment Replay | `app/api/gift-card-request/route.ts` | 150 | Gift card confirmation matched any user transaction by reference without checking transaction type (`debit`), gift-card metadata, or existing ownership of `payment_reference`. | High | Fixed | Enforced `type = 'debit'`, verified gift card metadata/description markers, checked existing `gift_card_requests.payment_reference` collisions (`409`), and added `Cache-Control: private, no-store, max-age=0`. |
| Missing Amount & Currency Check on Verification | `app/api/wallet/verify/route.ts` | 64 | Paystack redirect verification trusted payment status without checking `currency === 'NGN'` or verifying the settled kobo amount matched the transaction amount. | High | Fixed | Enforced `currency === 'NGN'` and verified `fromKobo(data.amount) >= Number(transaction.amount) - 0.01` before crediting or finalizing orders. |
| Missing Amount & Currency Check on Webhook | `app/api/webhooks/paystack/route.ts` | 73 | Paystack `charge.success` webhook handler did not verify `currency === 'NGN'` or paid amount sufficiency across booking, wallet funding, gift card, and membership flows. | High | Fixed | Enforced `currency === 'NGN'` and verified settled Paystack kobo/naira totals against expected DB transaction and booking amounts before marking paid. |
| Missing Amount & Currency Check on Reconciler & Polling | `lib/reconcile-payments.ts`, `app/api/wallet/fund/status/[reference]/route.ts`, `lib/booking.ts`, `app/api/bookings/verify/route.ts` | 48 | Background payment reconciliation, status polling, and booking confirmation did not enforce `currency === 'NGN'` or full paid amount verification. | High | Fixed | Added `currency === 'NGN'` and settled-amount >= expected-amount checks across all four payment finalization paths. |
| Unvalidated Payment Recovery State & PII Exposure | `app/api/payment/recover/route.ts` | 16 | Payment recovery queried a non-existent `item_type` column, exposed customer email/first name on unauthenticated `GET`, trusted mutable `item_details.amount`, and omitted kobo conversion (`toKobo`). | High | Fixed | Switched to authoritative DB `payment_type` and `amount`, stripped customer PII from unauthenticated `GET`, enforced owner checks on `GET`/`POST`, added `toKobo()` + pending transaction creation, and persisted wallet-recovered gift cards. |
| Unvalidated Wallet Gift Card Inputs | `app/api/wallet/pay/route.ts` | 30 | Wallet gift card checkout did not enforce whole-naira bounds, recipient details, or `itemDetails.amount` consistency against the debited amount. | Medium | Fixed | Added integer bounds (`100`–`10,000,000`), recipient name/email validation, and strict `itemDetails.amount === numericAmount` checks for `gift_card` debits. |
| Verification Code Collision for UUID Records | `lib/gift-card-verification.ts`, `lib/gift-card-code-helpers.ts`, `app/api/gift-cards/verify/route.ts` | 31 | Coercing UUID gift card IDs with `Number(uuid)` produced `NaN`, falling back to `1` and generating identical `DSGC-00001-...` verification codes across all UUID gift cards. | High | Fixed | Added full-UUID HMAC signing and verification (`DSGC-U<prefix>-<tag>`) plus prefix-scoped DB lookup and timing-safe HMAC validation against full database UUIDs. |
| Non-Cryptographic Token & Reference Generation | `lib/wallet.ts`, `lib/paystack.ts`, `app/api/wallet/pay/route.ts`, `app/api/admin/users/[userId]/reset-password/route.ts` | 935 | Recovery tokens, temporary admin-reset passwords, invoice numbers, and transaction references used `Math.random()`. | Medium | Fixed | Replaced all token, temporary password, invoice, and reference generators with `crypto.randomBytes()` / `crypto.randomInt()`. |
| Unescaped User Text in Transactional Emails | `lib/email.ts` | 1370 | Gift card admin, confirmation, receipt, and cancellation emails interpolated recipient names, occasions, messages, and sender names directly into HTML. | Medium | Fixed | Applied `escapeHtml()` to all user-supplied fields in `sendGiftCardRequestToAdmin`, `sendGiftCardConfirmation`, `sendGiftCardPaymentReceipt`, and `sendGiftCardPaymentCancelled`. |
| Silent Persistence Drop on Schema Mismatch | `lib/gift-cards.ts` | 53 | Live `gift_card_requests` required explicit UUID `id` and omitted optional columns (`recipient_phone`, etc.), dropping paid Paystack gift card rows silently inside error handlers. | High | Fixed | Probed column defaults via `information_schema.columns`, generated explicit `crypto.randomUUID()` IDs when needed, synced schema columns, and restored stranded transactions via idempotent backfill. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `lib/paystack.ts`, `lib/gift-card-verification.ts` | Paystack secret keys, database URLs, and HMAC signing secrets load exclusively from server `process.env` and are never returned to client bundles. |
| Database Queries | `lib/gift-cards.ts`, `app/api/admin/gift-cards/route.ts`, `app/api/gift-cards/verify/route.ts` | All queries use parameterized `$1`/`$2` bindings or tagged `sql` templates; user-supplied IDs and verification codes cannot alter SQL syntax. |
| Webhook Authenticity | `app/api/webhooks/paystack/route.ts`, `lib/paystack.ts` | Validates `x-paystack-signature` using HMAC-SHA512 over the raw body with timing-safe comparison (`timingSafeEqualStrings`). |
| Access Control | `app/api/admin/gift-cards/route.ts`, `app/api/user/activity/route.ts`, `app/api/gift-cards/verify/route.ts` | Admin/staff management and verification endpoints require authenticated `admin` or `staff` sessions; customer activity endpoints restrict rows to the signed-in user's ID/email. |
| Atomic Wallet Ledger | `lib/wallet.ts` | Wallet credits and debits execute as single atomic Postgres writable CTEs with `status = 'pending'` or `balance >= amount` guards, preventing double-credits and overdrafts. |

---

## PoC Verification

### 1. Cross-Feature Reference Replay & Amount Manipulation Blocked

#### Summary
| Field | Value |
|---|---|
| Issue Type | Cross-feature transaction replay & underpayment acceptance |
| Impact | High |
| Affected File | `app/api/gift-card-request/route.ts:150`, `app/api/webhooks/paystack/route.ts:73`, `app/api/wallet/verify/route.ts:64` |
| Test Scenario | Replay a `credit` (wallet top-up) reference when calling `POST /api/gift-card-request` with `paymentMethod: "paystack"`, or submit an underpaid / non-NGN Paystack webhook/verify payload. |

#### How It Was Fixed
`POST /api/gift-card-request` rejects any non-`debit` or non-gift-card transaction reference as well as any reference already linked to another gift card order (`409`). Paystack verify, webhook, and reconciliation paths verify both `currency === 'NGN'` and settled amount `>= expectedAmount` before finalizing state.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unauthenticated `POST /api/gift-card-request` or unsigned `POST /api/webhooks/paystack` hits route handler | Rejected with HTTP `401` |
| 2 | Authenticated `POST /api/gift-card-request` checks `tx.type === 'debit'`, gift-card metadata/description, and existing `gift_card_requests.payment_reference` | Non-gift-card or already-claimed references rejected (`400` / `409`) |
| 3 | Paystack verify/webhook checks `currency === 'NGN'` and `paidAmount >= expectedAmount - 0.01` | Underpayments or wrong currencies rejected without crediting or creating orders (**Handled Safely**) |

#### Conclusion
**Fix Verified** - Replay of non-gift-card transactions and underpaid/wrong-currency Paystack callbacks can no longer mark orders or wallet credits as paid.

---

### 2. UUID Gift Card Verification Code Collision & Tamper Rejection

#### Summary
| Field | Value |
|---|---|
| Issue Type | Verification code collision (`DSGC-00001` fallback on UUID IDs) |
| Impact | High |
| Affected File | `lib/gift-card-verification.ts:15`, `lib/gift-card-code-helpers.ts:27`, `app/api/gift-cards/verify/route.ts:44` |
| Test Scenario | Build verification codes for recovered live UUID gift cards (`baad74f0-a406-43fc-b0cf-ac47c1384ccc` and `d5a663a7-87a2-491d-8f4b-fa39fe998310`), tamper with the last HMAC character, and verify against a mismatched UUID. |

#### How It Was Fixed
UUID primary keys are serialized as `DSGC-U<8HEX>-<10HEX_HMAC>` using an HMAC-SHA256 tag over the full UUID, and `/api/gift-cards/verify` looks up prefix matches in Postgres before verifying the timing-safe HMAC tag against each row's full UUID.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `buildGiftCardVerificationCode("baad74f0-a406-43fc-b0cf-ac47c1384ccc")` runs | Produces unique `DSGC-UBAAD74F0-1D3F501FD3` |
| 2 | `verifyGiftCardCodeSignature` checks full UUID vs modified tag or wrong UUID (`00000000-0000-4000-8000-000000000000`) | Returns `validSignature: true` only for matching UUID and tag; returns `false` on any mismatch |
| 3 | Automated suite `bun test lib/gift-card-verification.test.ts` executed | **9 pass, 0 fail** |

#### Conclusion
**Fix Verified** - UUID-backed gift card orders produce unique cryptographic verification codes and strictly reject tampered tags or mismatched records.

---

### 3. Abandoned Payment Recovery PII & Access Control + Live Gift Card Order Recovery

#### Summary
| Field | Value |
|---|---|
| Issue Type | Abandoned payment PII/amount tampering & stranded paid gift card order |
| Impact | High |
| Affected File | `app/api/payment/recover/route.ts:16`, `lib/gift-cards.ts:242`, `app/api/user/activity/route.ts:18` |
| Test Scenario | Request `/api/payment/recover?token=invalid_token_check`, probe protected gift card endpoints without credentials, and trigger `backfillMissingGiftCardRequestsFromTransactions()` twice against live Neon Postgres. |

#### How It Was Fixed
`app/api/payment/recover/route.ts` uses authoritative `abandoned_payments.payment_type` and `amount`, strips customer PII when unauthenticated, enforces owner matching, and converts Paystack recovery charges with `toKobo()`. `lib/gift-cards.ts` generates explicit UUID primary keys when `gift_card_requests.id` has no DB default and syncs missing columns.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unauthenticated probes to `/api/admin/gift-cards`, `/api/admin/gift-cards/:id`, `/api/user/activity`, `/api/gift-cards/verify`, and `/api/payment/recover?token=invalid_token_check` | Returned `401`, `403`, `401`, `401`, `404` respectively |
| 2 | `backfillMissingGiftCardRequestsFromTransactions()` pass 1 ran against live Neon DB | Recovered **2** paid gift cards (`GC_MXZWYILQ_PHKFIQ` for ₦50,000 -> Wendy Atobatele, and `GC_OFFLINE_WF_MWC6K1OB_MICXIJ` for ₦35,000) |
| 3 | `backfillMissingGiftCardRequestsFromTransactions()` pass 2 ran immediately after | Returned **0** (idempotent, no duplicates) |

#### Conclusion
**Fix Verified** - Customer and admin dashboards now surface recovered paid gift cards cleanly, and protected recovery/admin/verification routes enforce strict authorization and data integrity.
