# Support ticket pages

One design for the three places a complaint or ticket is read: `/admin/complaints/[id]`, `/staff/complaints/[id]` and `/dashboard/support/[ticketId]`. The pages own data and actions; `components/support/ticket-case.tsx` and `ticket-ornaments.tsx` draw them.

- **The ticket.** The page opens on a ticket with a tear line, like `AppointmentTicket`, on the plum lattice and rosette of the `/consultation` title bar. Team pages carry the controls on the stub; the customer's carries the facts.
- **The lotus.** The logo's flower shows the status: a bud when open, a few petals in progress, a full bloom when resolved, at rest on water when closed. Team pages tap it, customers read it.
- **The customer's page** opens on a short banner: small lotus, what is happening, one line of what to do. The subject, sent date, journey and facts follow in the white, so the first phone screen is information, not ornament.
- **The review** is the lotus too (`petal-rating.tsx`): five petals, 1 to 5, over real radio buttons.
- **Priority** fills one to four round petals. Tickets filed by customers as `medium` are the team's `normal`.
- **The letter.** The customer's first message is set apart from the thread, signed and dated.
- **The thread.** The viewer is on the right. The team speaks in plum, the customer in pale plum, internal notes sit in a dashed outline with a lock.

Lexend Deca at the sizes the pages already used. `#7B2D8E`, `#9B4DB0`, `#5A1D6A`, their pale tints, white and greys only. No shadows, gradients, sparkle or zap icons.
