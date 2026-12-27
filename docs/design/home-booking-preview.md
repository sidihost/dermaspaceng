# Homepage treatment booking preview

## Surface and structure
This is a public-site explanation of the app's treatment-booking workflow, not a consultation intake form or a second checkout. Visitors first see a complete example review, then can explore branch → treatment → date/time → review. The existing homepage feature gate remains authoritative: ordinary visitors do not see this section while booking is off.

## Direction
Calm, recognisably Dermaspace. Keep the existing compact `max-w-3xl` container, booking title bar, typography, version footer, solid plum palette and phone-sized controls. Use an itinerary rail on desktop and four visible chapter buttons on phones. The shared `AppointmentTicket` is the signature element because it is the actual booking review artifact, not a decorative metaphor.

Considered alternatives: autoplay walkthrough (rejected: moving content is hard to inspect and the earlier implementation was removed); another branch-first mini-form (rejected: repeats the reported confusion); manual tour opening on the complete review (selected: visitors immediately see what they are booking).

## References
- Existing Dermaspace wizard and `AppointmentTicket`: actual layout, fields, line items and money presentation; reuse rather than redraw.
- Cal.com soft-app scheduling pattern: explicit sequential choices, calm neutral ground, one strong selection accent.
- Oura's restrained wellness hierarchy: quiet chrome, intimate treatment photography only where it explains the treatment.
- Deliberate deviation: begin with the complete treatment review, not an empty form; chapter controls let visitors inspect each ingredient at their own pace.

## Values and constraints
- Existing app font; 11/12px supporting text, 14px controls/body, 16/18px section heading.
- Spacing follows 4px steps; 12/16/20px panel padding; 44px minimum action targets.
- White and gray-50 surfaces; existing `--derma-purple` and `--derma-purple-dark` tokens; 12/16/24px existing corner sizes.
- No new shadows, gradients, sparkle/zap icons, fonts, dependencies or global styles.
- Reused booking title and appointment ticket remain unchanged.

## Behavior and data boundaries
Branches come from the existing public locations endpoint. Treatments, variant labels, prices and branch restrictions come from the same merged catalogue as booking. The small example set is derived from categories, not maintained as a business-value list. Dates follow the branch opening days; times are explicitly illustrative, bounded by opening hours, not claimed as live availability.

All example choices are local component state. No auth/profile reads for personalisation, no booking draft reads/writes, no availability requests, no customer fields and no payment or booking creation. Starting the real booking is a separate explicit link; the server gate still decides access.

## Visual review
First render review found repetitive explanatory copy making the phone panel taller than necessary, and alignment of day/time choices was overridden by the shared choice utility. Shortened the explanation and footer, centred date/time controls explicitly, then recaptured. Removed the completion tick from the review chapter so an example does not imply a confirmed appointment.

Inspected phone, tablet and desktop states; all chapter labels remain visible on phones. Browser checks cover all four chapters at 360, 390, 768 and 1440px, changed choices carrying to review, no horizontal overflow, no draft writes and no browser page errors.
