# Frontend release gaps — 12C.8

## Confirmed current strengths

- Prior authenticated axe scans passed for student, administrator and staff portal representative states (3/3); responsive student navigation passed on emulated widths.
- The approved light-only design and login layout remain in place. Recent shared palette/action sizing, student mobile navigation and route error-boundary work are documented in `archive/MILESTONE_12C_6B_AUDIT.md`.
- Public landing asset references now use synthetic CSS illustrations with visible “Synthetic demonstration” and “facilities unverified” labels. Landing copy identifies the project as an independent prototype and disclaims institutional endorsement.

## Remaining gaps

- A11Y-01 remains open: historical login contrast and administrator accessible-name scenarios have not both been conclusively reproduced and closed; broad authenticated routes, Hindi, interaction-state and manual keyboard/assistive-technology coverage remains incomplete.
- No NVDA, TalkBack or VoiceOver session or physical mobile device was evidenced. Do not claim WCAG conformance or first-time two-minute booking usability.
- Prior source counts were 582 `text-xs`, 67 exact 10/11px classes and 421 `rounded-full` tokens; named large feature modules remain. Those are historical measurements, not a new 12C.8 recount.
- Mobile accommodation selection, responsive large operational tables, complete Hindi content coverage and production-preview LCP/CLS/INP/Lighthouse measurements remain incomplete or unverified.
- Production build and archive scan after the 12C.8 asset-reference change were not run because only ~0.09 GiB free host RAM was observed. Withheld local images remain ignored and should not be distributed.

No full frontend redesign was performed in this audit. Keep the approved layout, theme and business flows unchanged while closing specific issues.
