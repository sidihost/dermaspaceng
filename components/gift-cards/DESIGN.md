# Gift card details

One page for admin, staff and the buyer. The gift is the hero; the working
details below it stay calm and quick to scan.

## Structure
- Stage: recipient's name in the lettering chosen for the card, value, sender,
  and the card itself. Tap the card or use Front / Back to turn it over.
- Progress: order placed, payment, approval, sent. Team status controls sit here.
- Personal message, people, delivery, payment, card design.
- Team only: assigned person, internal notes, print studio.

## Rules
- Flat colour only: no gradients, no shadows, no sparkle or zap icons.
- Stage `#3D1048`, `#4A1558`, `#5A1D6A` (existing card and brand purples),
  text white or `#E9D5FF`. Soft panel `#F3E8F7`. Actions `--derma-purple`.
- The stage curve is the curve on the card, scaled up.
- Existing fonts and Lucide icons. No new dependencies.
- The flip respects reduced motion, and the hidden side is hidden from readers.

## Card front
- One flat colour, one curved wing, one realistic photo per occasion, set text.
- Photos are transparent square WebPs in `public/images/gift-cards`. Their
  position lives in `lib/gift-card-art.ts` and nowhere else.
- The screen card, `lib/gift-card-print-pdf.ts` and `lib/receipt-pdf.ts` all draw
  this card. Change them together. Without a photo they draw a plain card.

## Card back
- Same surface as the front. The lotus photo holds the QR on a white tile,
  ringed in the card colour, so it scans.
- Sizes use container units, so both sides keep their proportions at any width.
- Without a code the back is private. The buyer's page uses this version.
