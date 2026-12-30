# Consent contract

## Design
The existing Dermaspace Lexend Deca, plum (#7B2D8E / #5A1D6A), white and neutral palette is the anchor. The existing authentic `BrandButterfly` mark is reused unchanged. The surface is a calm, full-width bottom band: explanation first, equal Accept / Reject actions second, optional per-purpose controls on request. The header/footer's restrained typography and the notification settings' simple labelled controls are the two internal references; the deliberate difference is equally prominent acceptance and rejection, never a highlighted accept button.

Body 14px, supporting copy 12px, headings 18/20px, 44px minimum buttons; 8/12/16/20/24px spacing rhythm. One top border, white ground, no shadow, gradient, sparkle or zap. The band scrolls within 85dvh, has safe-area padding and does not trap focus or block page access. Explicit settings opening focuses the heading and returning restores the invoking control.

## Behaviour
- Necessary sign-in/security/booking storage continues. No optional scripts, pageview identifier or signup funnel identifier before consent.
- Analytics allows Umami, configured Google Analytics / Clarity, first-party page views and signup journey analytics. Marketing allows configured Meta/TikTok/Tawk. GTM and arbitrary custom scripts require **both** analytics and marketing because their contents cannot be classified here.
- Fingerprint is removed from app startup; only the integration-check page mounts its provider after device-recognition consent.
- `ds_consent` (SameSite=Lax; Secure on HTTPS), `ds.cookies.preferences`, current version and timestamp record the browser choice for 180 days. Old `accepted` / `dismissed` flags alone do not opt anyone in.
- The legacy `ds.cookies.consent` flag is mirrored as `accepted` or `dismissed`, and `ds:cookies-settled` fires after **any** choice, preserving notification prompts in #552/#554. Browser-push permission is separate from analytics consent.
- Withdrawal persists first, removes known accessible optional identifiers and reloads to unload vendor timers/listeners. Other tabs reconcile on storage/focus/pageshow; expiry is checked while open. No browsing before acceptance is backfilled.
- `/api/track/pageview` and signup telemetry independently check current analytics consent before database writes. Other authentication/security and user-requested chat/payment functionality are not analytics and remain operational.

## Measurement impact
Rejecting analytics excludes that visitor's future visits from Umami, the first-party `page_views` table (including #553's customer history), configured GA/Clarity and signup funnel analytics. There is no retrospective fill. Existing history is not deleted. Counts will be lower and represent consenting visitors, not all traffic. Rejecting marketing stops pixels/custom GTM tags; rejecting device recognition disables the integration check. Sign-in, bookings and browser push still work.

## Legal / deployment limits
This is an opt-in implementation, not legal certification under the NDPA or GDPR. Administrators must audit their GTM/custom scripts, disclose actual vendors, data retention, controller identity and international-transfer safeguards, and keep any database-published privacy policy aligned. This PR updates bundled privacy copy and initial editor seed only; it neither republishes a policy nor writes a live database. The always-current `/cookies` disclosure is linked directly from the banner, so it is not hidden by a published privacy document.

JavaScript cannot erase earlier server records or third-party / HttpOnly cookies. Clearing accessible known identifiers is best effort; the consent gate and reload prevent new optional loading after withdrawal. Necessary hosting and minimal error/security diagnostics still operate. New plugins must be classified here; unknown scripts require both purposes and unknown built-ins default to no execution.
