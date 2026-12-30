# Admin profile detail direction

These are operational app screens, not marketing pages. Keep Lexend Deca,
the existing plum ladder, console chrome, data, permissions and handlers.
Millen explicitly requested new layouts for these two pages, overriding the
older colour-sweep instruction to preserve their layouts.

## Content structure

- Client: identity and contact → edit/email → optional account controls →
  grouped relationship summary → existing security, membership, analytics
  and record panels.
- Staff/admin: identity and contact → optional account-access disclosure →
  performance summary → recent activity and ticket history.

## Direction and references

Calm competence. Considered a dense CRM rail, a spacious wellness dossier,
and a practical identity-first profile. Chose the last: the name anchors the
screen, fill-separated controls support frequent work, secondary actions
are not competing with identity.

- Attio/Stripe dashboard patterns: scan-aligned data and explicit grouping
  (information architecture, density). 4px spacing grid, 12px data labels,
  14px section headings, 18px summary values, tabular numerals.
- Notion/Cal.com app patterns: soft filled surfaces instead of outlined
  cards (layering, craft). 16px main radius, 12px inset radius, 8px controls,
  20–32px padding, 24px section gaps, no shadow.
- Deliberate Dermaspace deviation: retain Lexend Deca and plum rather than
  adopting either reference's identity; 24/30px semibold personal names,
  sentence-case status labels, a plum-tinted access area, and optional
  native disclosure for sensitive client actions.

No decorative imagery is needed in a profile: the existing avatar is the
human anchor, and photos must never be invented as customer records.
White → neutral page → plum tint creates the value ladder; plum text uses
the established dark tokens. Primary client actions are solid plum.
Mobile controls have 44px touch height, wrap instead of compressing, and
receive explicit keyboard focus.

## Review refinements

Equal-height contact chips form an aligned two-column phone layout. Edit is
the sole primary client action; email is secondary. Role labels are title
case. Compact sign-in methods and optional access controls bring the first
phone summary at least as early as main (measured in the fixture renderer).

## Visited-page history

The client profile keeps five recent, uncut visits with a full-history link.
The dedicated admin page follows identity → visit count and privacy note →
newest-first timeline → load older visits. Full paths and referrers wrap,
timestamps use Lagos time, and a neutral inset separates the recorded URL
from the page title. Sensitive query/fragment values are redacted on the
server, including nested redirect URLs. URLs are text records, not executable
links, so stored auth or unsafe links cannot accidentally be replayed.
