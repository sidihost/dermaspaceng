# Complete profile

A one-time welcome, not an admin form. Same four steps, words, checks and saving as before;
only the look belongs to this note.

- **Even corners.** All four corners of a surface match: `rounded-3xl` for the photo, form panel
  and `rounded-2xl` for the reminder card and small photo, `rounded-xl` for bars, fields and buttons. No cut, leaf or one-sided corners.
- **Progress.** One continuous rounded bar that fills in. No lines or dashes between steps.
- **The badge grows up.** The circle on the photo is the Dermaspace butterfly on
  the photo step, then the person's own picture or initials.
- **One photo per step**, none repeated, and a fifth for the reminder. Each uses photos already
  in `public/images`. To change one, edit `STEP_PHOTOS` in `components/auth/profile-setup-art.tsx`.
- **Type.** The clinic's own lettering: bold Lexend headings, small capitals for the step count
  and field labels, and the original text sizes. No serif. Only the text typed into a field is
  larger (16px on phones).
- **Colour.** White page, `derma-50` panel, `derma-600` for the current step and main action.
  No shadows, gradients, sparkle or zap icons.
- **Layout.** From 1024px the photo stays in view on the left while the form scrolls. Below
  that it sits beside the heading, so it adds little height above the form.
- **Sizes.** Compact: 38px fields, 40px buttons, tight gaps. Field text is 16px on phones only,
  so iPhones do not zoom when one is tapped.
