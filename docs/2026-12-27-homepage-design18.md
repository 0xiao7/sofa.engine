# Homepage clarity acceptance — 2026-12-27

The homepage now opens directly on its practice action. The existing Twilight color tokens, brand, real product video, legal excerpt, plan prices, entitlements, checkout links and analytics remain in place. The removed introductory overlay no longer blocks the page or intercepts Enter, Space and scroll keys.

## Eighteen criteria

| Criterion | Implementation and acceptance |
|---|---|
| 1. Remove redundant explanation | One short practice/privacy boundary; concise mode and video copy; repeated proof/stat strips and manifesto removed. Paid benefits appear once, with differences on the four plan cards; the closing section contains only its action and refund link. |
| 2. Remove decorative English labels | Removed the acronym expansion, SECTION/MODE/PLAN counters, fake browser path and NEXT/SCROLL ornaments. SoFa, SRS definitions, payment brands and technical identifiers remain where meaningful. |
| 3. Express relationships through layout | Primary practice action and secondary resources form separate columns on desktop and a sequential layout on mobile. |
| 4. Prefer a useful visual | The existing real inline product video remains; its source, poster and tracking are unchanged. Legal text remains text rather than a decorative illustration. |
| 5. Make choices visible | Four practice modes remain visible links; no new dropdown is introduced. The existing optional exam-path selector remains available lower on the page. |
| 6. One main action per context | The hero has one solid practice button. Pricing is a text link; navigation login is secondary. Parallel plan choices remain in the plan comparison. |
| 7. Reserve labels for meaningful information | Removed redundant mode tags and the unsupported high-frequency badge. Retained plan distinctions, scope and legal identifiers. |
| 8. Avoid nested frames | Mode cards become open rows with separators. Removed the pretend hero UI and the pretend legal-card navigation/status controls. |
| 9. Clear hierarchy | One h1; section h2s; step/plan h3s; readable body measure, text sizes and source labels. |
| 10. Reflect the actual product | Links lead to actual practice, daily question, law-update and original-text surfaces. The legal block is explicitly an original-text display. |
| 11. Remove gratuitous shadows | Removed homepage shadows and glow styling. Shared dialog logic is untouched. Focus uses visible outlines rather than shadow effects. |
| 12. Describe the learner's situation | Copy starts with a confusing point to practise, then checking the original text and returning to review. |
| 13. Remove gradients and glow | Removed gradient, blur, pulse and ornamental grid effects, including unused rules for removed components. |
| 14. Avoid decorative emoji | No decorative emoji added. Navigation arrows and native disclosure controls retain their action meaning; existing exam-selector taxonomy remains unchanged. |
| 15. Use real numbers | Removed high-frequency claims, setup-time promises, overly precise video duration and the stale exam countdown. Plan prices, durations and legal numbering remain unchanged. Exam-day availability uses the existing canonical target policy; current unavailable targets are disabled, and monthly is the primary current offer. |
| 16. Restrained radii | Existing small control radii remain; open mode rows have none. The real video/legal display use a restrained radius. |
| 17. Group by spacing | Consistent section gutters and spacing, mobile stacking, larger touch areas and scroll offsets account for the sticky navigation. |
| 18. Start from references | Used the existing production homepage and real product material as references, preserving the established brand rather than introducing a new style or generated mock UI. |

Shared paid-benefit copy replaces repeated per-card lists. The free plan still excludes saved progress and SRS; the exam-day plan still specifies its exam-based deadline and post-exam buffer. Monthly and quarterly periods, savings, target settings, email delivery and renewal-by-repurchase remain explicit. This is a presentation consolidation, not a change to entitlements.

## Checks

- `node --test tests/*.test.mjs`: 808 passed, zero failed or skipped.
- `git diff --check`: passed.
- Exact baseline comparison: palette declarations, plan titles, periods, prices and checkout attributes, legal excerpt text, native video attributes, external script URLs and video event script are unchanged.
- Native Safari responsive mode: inspected 375px, 390px and 1440px widths; hero, visible mode choices, plan comparison and FAQ. No visible horizontal clipping in the inspected content.
- Main practice button opens the existing no-login quiz surface. No answer was submitted.
- FAQ opens with click and toggles with Return. Keyboard focus has a visible outline. No custom homepage keyboard interception remains.
- Safari's original tabs were preserved; only the review tab was closed after QA.

## Acceptance limits

These are responsive-browser observations, not certification on every physical device or assistive technology. Video controls toggled play/pause, but captured video frames were black in this Safari session; that capture was not recorded as a playback failure or a visual pass by the author. The video asset and its attributes are unchanged. The independent reviewer subsequently verified actual video frames in a separate browser session. Payment, account activation, retention and exam applicability were not transacted or reapproved as part of this presentation change.

Exam-day purchase is disabled by default without JavaScript or a usable catalog. The existing `examDayPlanState` policy must approve the selected target before a real checkout anchor is created. The anchor preserves its original campaign and tracking fields and carries the selected exam key; a click rechecks availability. Current expired/unconfigured/disabled targets and a synthetic eligible future target are covered by tests. No future official exam date is invented.

The independent reviewer owns the final merge, deployed-page verification and rollback milestone.
