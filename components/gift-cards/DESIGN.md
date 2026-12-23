# Gift card details

This is a working app surface, not a marketing page. The card itself is the
visual centerpiece; the rest should be calm, scannable, and familiar.

## Structure
- Back navigation and role-appropriate verifier.
- Large existing card artwork, value, sender/recipient and chosen style.
- Team-only print studio disclosure: all existing export and verification tools.
- Status, people/message, delivery, payment/receipt; internal team details last.
- Customers follow the same reading order without internal fields or controls.

## References and direction
The existing admin consultation details page supplies the neutral canvas,
hairline divisions and clear operating controls. The dashboard transaction
receipt supplies the artwork-first payment context and plain receipt link.
We keep those two in-app anchors rather than importing an outside aesthetic.
The deliberate difference is progressive disclosure of the technical print
studio, allowing one large card front to lead instead of two competing sides.

## Existing system, held
- Existing app font and gift card typefaces; no font or icon dependencies.
- Brand `--derma-purple` (#7B2D8E), white and gray surfaces.
- 12/14/16/24/36px type scale; 16/20/24/32/40px spacing; 16px outer radius.
- Hairline separators, no box shadows or added gradients.
- Existing Lucide icons; no sparkle or zap icons.
- Shared artwork is unchanged, including its occasion illustration.

## Review
First screenshots exposed two weak details: the standalone buyer surface
needed its own outer gutter, and the delivery schedule was showing an
unnecessary time for a date-only field. Both were corrected and recaptured.
The preview, production build, tests and role-specific browser checks use
synthetic local data only.
