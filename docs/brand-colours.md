# Dermaspace interface colours

Keep the existing Lexend Deca typography, component sizes and page layouts.
Use the existing plum identity (`#7B2D8E`, light `#9B4DB0`, dark `#5A1D6A`),
white and neutral greys. The `derma-50` through `derma-950` Tailwind tokens in
`app/globals.css` provide the shared tint/shade ladder; `derma-500`, `600` and
`800` are the three exact existing brand colours.

## States

- Interactive and informational accents: plum.
- Errors, failures, warning and destructive actions: plum, retaining the
  explicit error/warning wording, warning/archive/delete icon and confirmation
  copy. A destructive button uses the semantic foreground token in either theme.
- Operational/success utilities formerly using green, emerald, teal or lime:
  neutral greys, retaining checkmarks, state names and existing filled treatments.
- Existing completed/selected solid-plum treatments remain solid plum.
- Pending, paid, failed, cancelled and completed labels keep their meaning;
  never use a colour-only legend or remove their labels.
- Charts use plum shades and neutrals, retaining labelled legends and tooltips.

Do not introduce shadows, gradients, sparkle icons or zap icons.

## Deliberate scope boundaries

- Provider and social marks (Google, Microsoft, Facebook, WhatsApp and Telegram),
  photographs and the existing festive logo hat keep their original colours.
- User-selected gift-card artwork and its persisted named design palettes in
  `lib/gift-card-templates.ts` are artwork, not interface status colours, and are
  unchanged. Their previews, email artwork and PDFs retain the selected design.
- User-uploaded images, externally supplied map tiles, user-authored rich email
  content and stored/custom illustration colour inputs are not rewritten.
- The complaint/ticket detail files and ticket review prompt belong to PR #534;
  the homepage booking section belongs to PR #535. This sweep does not edit them.

Run `npx --yes tsx@4.21.0 --test tests/brand-palette.test.ts` to check interface
utilities, the brand anchors, lightness ordering, common AA text/background
pairings, destructive foreground tokens and first-party email alert colours.
The narrow parallel-work exclusions can be removed after the other PRs land.

## Non-colour severity cues

Negative/error surfaces use a stronger plum tint, deep text and semibold weight;
destructive filled actions use deep plum. Existing alert/delete icons remain.
Failed/overdue payment chips use solid deep plum with white semibold text,
paid stays pale, and cancelled/refunded outcomes are struck through.
