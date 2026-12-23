# Gift card details

One page for admin, staff and the buyer. The gift is the hero; the working
details below it stay calm and quick to scan.

## Structure
- Stage: recipient's name, value and sender in one line, and the card itself.
  Tap the card or use Front / Back to turn it over.
- Progress: order placed, payment, approval, sent. Team status controls sit here.
- Personal message, people, delivery, payment, card design.
- Team only: assigned person, internal notes, print studio.
- `components/shared/detail-page.tsx` holds the stage, panels and steps. The
  consultation details pages use the same ones.

## Rules
- Flat colour only: no gradients, no shadows, no sparkle or zap icons.
- Stage `#7B2D8E` with curves `#6B2480` and `#5A1D6A`, text white or `#E9D5FF`.
  Soft panel `#F3E8F7`. Actions `--derma-purple`.
- Keep it compact: stage names stop at 42px, pictures never fill the screen.
- Photos stay in white, lilac and purple, with only natural greens beside them.
- Existing fonts and Lucide icons. No new dependencies.
- The flip respects reduced motion, and the hidden side is hidden from readers.

## Card front
- One flat colour, one curved wing, one realistic photo per occasion, set text.
- Photos are transparent square WebPs in `public/images/gift-card-art`. Their
  position lives in `lib/gift-card-art.ts` and nowhere else.
- `lib/gift-card-canvas.ts` draws the same front for PDF and image receipts,
  with the site fonts. `lib/gift-card-print-pdf.ts` draws the print files.
  Change them together. Without a photo they draw a plain card.
- A fine-line lotus is engraved behind the photo, on both sides.

## Card back
- Same surface as the front. The lotus photo holds the QR on a white tile,
  ringed in the card colour, so it scans.
- Sizes use container units, so both sides keep their proportions at any width.
- Without a code the back is private. The buyer's page uses this version.
