# FP/OS Classic Edition: refinement pass

## Scope and decisions

Baseline: `For-Poem-FPOS-Classic-Edition.zip`. This is an incremental polish pass, not a new visual identity. Preserve all 18 registered app IDs, all 13 games, four pastel themes, original art, private data boundaries, admin studio, offline infrastructure and existing credits. No new runtime dependencies or schema migrations. No external assets or services added.

Applied repository skills: `for-poem-responsive-shell`, `for-poem-animation`, `for-poem-art-direction`, `for-poem-character-design`, `for-poem-quality-control`. Read their requirements and relevant specifications. No access to skills installed on the user's Mac. Existing privacy contracts were left intact.

## Changes

- Classic chrome: square taskbar, controls, dialog and settings edges; clear pressed/focused/minimized state; consistent bevels, resize grip and active title contrast; improved desktop label contrast and toast positioning. Mobile form text and settings touch targets, compact taskbar and responsive switcher.
- Navigation: geometric arrow navigation for desktop shortcuts, Home/End, Start search Enter composition guard, window menu outside click and Escape, localized window-menu labels, status descriptions in the window switcher.
- Taskbar: skip redundant reconstruction on clock/visibility/resize refreshes when state is unchanged; preserve horizontal scroll and keyboard focus on changes; distinguish minimized and running tasks.
- Window lifecycle: transition generations prevent obsolete exit promises from hiding later state; persist clamped normalized geometry with a safe fallback for corrupt values; serialize layout writes; restore mobile history only for valid open routes; cancel drag on pointer cancellation; prevent window shortcuts from interfering with text editing and modal dialogs. Focus next active app when closing a window.
- Startup: keep desktop, taskbar and window layer inert during name onboarding; avoid stray pet roaming during setup, opening, Start menu or keyboard focus; start watchdog before animation setup; gracefully handle unavailable animation allocation.
- Motion: reduce critical window entry to 240ms desktop/260ms mobile and exit to 190ms (130ms low quality); resize/maximize transition 280ms; quicker app content reveal; preserve cinematic opening and reduced-motion support; transition feedback for notifications. No new permanent full-screen animation.
- Audio: handle Web Audio initialization failure and allow retry; avoid scheduling silent or malformed voices; suppress obsolete system sounds or volume-zero changes while awaiting audio resume; fallback for browsers without cancelAndHoldAtTime.
- Persistence and companion: serialize preference writes and prevent stale asynchronous preference reload; avoid replacing an unchanged companion SVG/button; restore idle artwork after sleep; revert interrupted companion/decor dragging. Existing artwork and pose catalogue retained.
- App utility: surface rejected confirmation actions rather than leaving an unhandled rejection.

## Verification (actual)

| Check | Result |
|---|---|
| Frontend Node unit tests | PASS 47/47, including six added regression tests |
| JavaScript syntax, src/tests/scripts/server/api/studio | PASS |
| TypeScript | PASS for existing model-only tsconfig scope |
| CSS syntax | PASS using installed PostCSS parser |
| Asset audit | PASS |
| Full service tests | BLOCKED, missing web-push dependency |
| Dependency installation | BLOCKED, offline npm cache missing package tarballs; installed Node 22 differs from project's Node 24/26 requirement |
| Production build, ESLint, public build audit | NOT RUN, required npm dependencies unavailable |
| Browser smoke | BLOCKED at navigation, Chromium ERR_BLOCKED_BY_ADMINISTRATOR |
| New Playwright regression cases | Authored, NOT RUN |
| Real mobile, cross-browser, performance/soak and backend integration | NOT RUN |

No claim of browser-level verification or production readiness. No rendered screenshots of this revision could be obtained. Visual refinements are source-level changes. The complete feature set was retained at source level, not revalidated end-to-end. The earlier screenshots and reports remain historical evidence only.

## Reproduce on a supported machine

```sh
npm ci --ignore-scripts
npm run verify
npx playwright install chromium firefox webkit
npm run test:e2e
```

Review startup, desktop with eight windows, rapid minimize/restore, all apps and games, data persistence, sound mute, 320px and 390px phone layouts, reduced motion, zoom, offline and consent flows. Configure the backend independently before running integration tests.
