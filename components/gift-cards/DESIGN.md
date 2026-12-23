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

## Card back
- Same colour and wing as the front. The lotus holds the QR where the front
  holds its occasion medallion. QR stays dark on a white tile so it scans.
- Sizes use container units, so it keeps its proportions at every width.
- `renderCardBackAt` in `lib/gift-card-print-pdf.ts` draws the printed back.
  Change both together.
- Without a code the back is private. The buyer's page uses this version.
