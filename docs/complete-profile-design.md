# Complete profile

A one-time welcome, not an admin form. Same four steps, words, checks and saving as before;
only the look belongs to this note.

- **Wing corner.** One large corner per surface, from the logo's wing and the cookie card.
  The photo, the form panel and the reminder card share it.
- **The badge grows up.** The circle in the photo's cut corner is the Dermaspace butterfly on
  the photo step, then the person's own picture or initials.
- **One photo per step**, none repeated, and a fifth for the reminder. Each uses photos already
  in `public/images`. To change one, edit `STEP_PHOTOS` in `components/auth/profile-setup-art.tsx`.
- **Type.** Playfair (`font-serif`) for the page heading only, Lexend for everything else.
- **Colour.** White page, `derma-50` panel, `derma-600` for the current step and main action.
  No shadows, gradients, sparkle or zap icons.
- **Layout.** From 1024px the photo stays in view on the left while the form scrolls. Below
  that it sits beside the heading, so it adds little height above the form.
- **Fields.** 52px tall with 16px text, so iPhones do not zoom when one is tapped.
