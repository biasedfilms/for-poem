# For Poem pre-release audit

**Run:** 2026-12-08, local macOS  
**Runtime:** Node 26.14.0, npm 11.21.3, Playwright 1.65.2  
**Browsers:** Chromium 159, Firefox 159, WebKit 27.2  
**Scope:** Read-only product audit, local verification and audit evidence. No product source was changed. No commit, push or deployment was made.

## Release verdict

**NO-GO. Release remains unapproved.** Two user-facing defects were reproduced. The full browser suite is red, with four additional test-tool failures or reliability problems. Local unit, build, privacy, disposable database and Studio checks passed. No P0 security or data-loss issue was observed in the checks run.

The workspace has no Git metadata, so its original dirty state and source revision could not be established. Actual Safari, physical mobile devices, assistive-technology use and hosted services were not tested. The local findings below do not claim universal device or production readiness.

## FIX

### F01. Preserve the selected Notes entry across locale changes

**Priority:** P2  
**Status:** Confirmed product defect. The note body remained stored; the editor selection did not.

- **Evidence:** The regression at [local-apps.spec.js](../../tests/e2e/local-apps.spec.js#L258) failed in Chromium, Firefox and WebKit. [Before](./evidence/notes-before-locale-change.png) shows the open editor. [After](./evidence/notes-after-locale-change.png) shows the note in the list and an empty-state panel. A follow-up Chromium run with synthetic data reselected the note and read the original body unchanged.
- **Cause:** [local-writing.js](../../src/apps/local-writing.js#L6) stores selection in a `WeakMap` keyed by the DOM root. [windows.js](../../src/core/windows.js#L345) replaces that root during `relocalize()`. The new mount reads selection using the new root at [local-writing.js](../../src/apps/local-writing.js#L191), so it opens the empty state.
- **Proposed fix:** Keep selected-entry state in a stable app/database scope across locale remounts, then reopen the same entry and restore appropriate focus. Preserve the existing device-only storage boundary.
- **Acceptance:** Switch locales with an existing and a newly edited note open. The same note remains selected, its title and exact body remain visible, focus is sensible, and Notes and Journal continue to persist only on-device.
- **Before / after:** Before, locale change closes the editor. After inspection, reselecting the synthetic note recovers its unchanged body. No product fix was applied in this audit.

### F02. Restore onboarding focus after dismissing the opening in WebKit

**Priority:** P2  
**Status:** Confirmed WebKit keyboard-focus defect. Root cause remains a hypothesis.

- **Evidence:** [motion.spec.js](../../tests/e2e/motion.spec.js#L37) passes in Chromium and Firefox but fails in WebKit after Escape. The welcome panel is visible, but the optional capybara-name field is still unfocused. See [WebKit capture](./evidence/onboarding-focus-webkit.png).
- **Likely cause:** The opening closes a native `<dialog>` in [opening.js](../../src/systems/opening.js#L68), then onboarding synchronously focuses the name input in [main.js](../../src/main.js#L450). WebKit may restore focus after that synchronous focus call. This ordering is consistent with the observed failure but has not been proven.
- **Proposed fix:** Restore focus after native dialog close/focus restoration, while avoiding focus theft if the user has moved to another control.
- **Acceptance:** Keyboard dismissal focuses the name field in WebKit, Chromium and Firefox; Tab order remains usable; reduced-motion and pointer flows do not lose or unexpectedly steal focus.
- **Before / after:** Before, WebKit leaves focus inactive after Escape. No product fix was applied.

### F03. Make the reduced-motion Arcade setup match the opening behavior

**Priority:** P2  
**Status:** Confirmed E2E setup defect, not a product defect.

- **Evidence:** The full E2E run has three Arcade failures, one per engine. [arcade.spec.js](../../tests/e2e/arcade.spec.js#L7) always clicks “Skip opening”. The failing reduced-motion case at [arcade.spec.js](../../tests/e2e/arcade.spec.js#L222) enables reduced motion first. [motion.spec.js](../../tests/e2e/motion.spec.js#L49) confirms reduced motion completes the opening automatically, so that skip button is not available.
- **Proposed fix:** Make the shared setup wait for the welcome state and skip only when the opening is actually present.
- **Acceptance:** The reduced-motion Arcade case passes in all three engines while still verifying locale and reduced-motion behavior. No app behavior is weakened to satisfy the test.

### F04. Make the Settings animation wait bounded and diagnosable

**Priority:** P2  
**Status:** Confirmed E2E failure. The underlying cause is unverified and is not confirmed as a product defect.

- **Evidence:** The Chromium-only Settings test timed out three times, including an isolated run with a 90-second timeout, at the broad `getAnimations({subtree:true})` wait in [desktop.spec.js](../../tests/e2e/desktop.spec.js#L117). A separate Playwright run against the same preview completed all four themes, found zero serious or critical axe violations, moved the decoration by keyboard, exported the device backup and confirmed the selected theme after reload.
- **Current diagnosis:** The app workflow works in the standalone run. The test-runner wait remains reproducibly unreliable, but the reason it stalls in the test fixture has not been established. Do not treat this as proof of a Settings product bug.
- **Proposed fix:** Replace the unbounded whole-subtree animation wait with a bounded, relevant readiness assertion or capture unresolved animation details when the wait times out.
- **Acceptance:** The targeted Settings test passes repeatedly in fresh Chromium contexts within its timeout, audits all four themes, completes decoration and backup actions, and confirms persisted theme selection.

### F05. Repair the motion profiler's readiness and window selectors

**Priority:** P2  
**Status:** Confirmed audit-tool defects.

- **Evidence:** [profile-motion.js](../../scripts/profile-motion.js#L31) waits for `.opening-overlay` to have count zero immediately after navigation. On a cold load, the app may not have created the overlay yet; the script then looks for the welcome heading too early and fails while the opening is present. Its repeated-cycle check uses `[data-app="piano"]` at [profile-motion.js](../../scripts/profile-motion.js#L74), which also matches non-window app controls. A run using that selector still found one match after Piano closed. The corrected one-off harness used an explicit opening-ready guard and `.app-window[data-app="piano"]` and completed.
- **Proposed fix:** Wait for the opening to appear or for a definitive boot-complete mark before waiting for it to leave. Scope lifecycle assertions to `.app-window`.
- **Acceptance:** The checked-in profiler completes both desktop and throttled-mobile samples, then all ten replay/Piano cycles, with zero opening nodes or animations after each cycle.

### F06. Use the correct accessible role in the live-server smoke test

**Priority:** P3  
**Status:** Confirmed smoke-test assertion defect.

- **Evidence:** [check-live-server.js](../../scripts/check-live-server.js#L36) expects an “Applications” heading after reload. The application exposes it as a region, not a heading; the app and persisted Calculator were present when the assertion failed. The established E2E assertion uses the region role in [desktop.spec.js](../../tests/e2e/desktop.spec.js#L73).
- **Proposed fix:** Assert the accessible region rather than a nonexistent heading.
- **Acceptance:** The live-server smoke check completes reload, Piano and mobile checks, and reports no page errors, failed HTTP responses or third-party requests.

## POLISH

### P01. Verify touch and safe-area behavior on physical devices

**Priority:** P3  
**Status:** Follow-up recommendation, not a verified visual defect.

- **Affected files:** None; this is a physical-device verification task.
- **Evidence:** Emulated 1440×900, 820×1180, 390×844 and 844×390 layouts fit their viewport with no horizontal overflow. Physical iPhone, Android and tablet checks were unavailable.
- **Recommendation:** Keep the current art direction; complete touch, safe-area, rotation, zoom and on-screen-keyboard checks on physical devices before claiming device readiness.
- **Acceptance:** No clipped controls or content, usable touch targets, and expected layout through rotation and keyboard appearance on supported devices.

No redesign recommendation was supported by the screenshots. The pastel pond scene, pixel-style desktop shell and capybara rendering were visually coherent at the tested sizes.

## ADD

No verified feature additions. Keep the approved scope at 17 applications and 13 Arcade games; do not expand it based on this audit.

## REMOVE

No verified removal candidates. No dead or fake control was identified in the tested flows.

## PRESERVE

- Preserve the existing capybara silhouette, pose language, accessory placement and authored vector artwork. A fresh [four-slot outfit capture](./evidence/capybara-wardrobe-four-slots.png) shows the hat, bow, coat and toy layers together.
- Preserve the romantic-first, pastel/retro visual direction and existing Mikael Kalesaran credits.
- Preserve English/Indonesian switching, adaptive reduced-motion behavior, device-only personal notes and explicit consent boundaries.
- Preserve all 17 apps, Music Box, all 13 Arcade entries, the local offline Arcade pack and existing persistence behavior.
- Preserve safe demo content only. Browser/server fixtures used in this audit were synthetic and local; no production service or real personal content was used.

## Verification results

| Check | Result | Evidence |
|---|---|---|
| `npm run verify` | **PASS** | Lint, typecheck, 60 unit tests, production build, asset audit and public-artifact audit. Build output was 55 files, about 888 KiB; compressed JavaScript 44,540 bytes and CSS 15,455 bytes. |
| `npm run test:privacy` | **PASS** | 5 tests passed. |
| `FOR_POEM_TEST_POSTGRES=1 FOR_POEM_TEST_BROWSER=chromium FOR_POEM_TEST_CAPTURE=docs/audits/evidence/studio-browser-flow.png npm run test:integration` | **PASS** | 8 tests passed, including auth/CSRF, roles, publication/withdrawal, sync privacy and browser authoring. Evidence: [Studio browser capture](./evidence/studio-browser-flow.png). |
| Full `npm run test:e2e` | **FAIL** | 144 tests: 122 passed, 14 skipped, 8 failed across Chromium, Firefox and WebKit. Failures map to F01 (3), F02 (1), F03 (3) and F04 (1). |
| Focused responsive/capybara E2E | **PASS** | 6 tests: 320px mobile shell, pet poses, companion shelf/wardrobe, and opening at mobile portrait, tablet portrait and mobile landscape. |
| Service worker/offline Arcade E2E | **PASS** | Chromium installed the worker, reloaded offline, opened downloaded Arcade and found no private API/Studio paths in cache. |
| Four viewport shell capture and layout check | **PASS** | [Desktop](./evidence/home-desktop-1440x900.png), [tablet](./evidence/home-tablet-820x1180.png), [mobile portrait](./evidence/home-mobile-390x844.png), [mobile landscape](./evidence/home-mobile-landscape-844x390.png). Document and shell dimensions matched the viewport in each capture. |
| Axe checks | **PASS with limits** | No critical, serious or moderate findings at the four shell viewports. Settings checks found no critical or serious findings across all four themes. These automated checks do not replace screen-reader or physical-device testing. |
| Capybara actions and wardrobe | **PASS** | Browser exercise covered all 11 care actions, carry/put-down and invite/dismiss. All 20 wardrobe pieces rendered in preview; 12 starter pieces equipped, 8 locked pieces remained preview-only, and a four-slot outfit survived app close/reopen. |
| Browser console/network smoke | **PASS for sampled flows** | Responsive captures and exercised workflows had no page errors or failed requests. The sampled shell made no third-party requests. |
| 30-minute opening/Piano soak | **PASS with limits** | 146 cycles / 1,800 seconds, zero page errors. DOM and listener counts stabilized and ended below their plateau; post-GC heap rose by 854,488 bytes. Timer and object-URL counts were not measured. |
| `scripts/profile-motion.js` | **FAIL as checked in** | Cold-start readiness and Piano locator defects are F05. A corrected one-off Playwright harness completed and produced the metrics below. |
| `scripts/check-live-server.js` | **FAIL as checked in** | Wrong accessible-role assertion is F06. |

### Performance observations

No product changes were made, so there is no before/after performance delta to report. A corrected one-off lab harness ran on local headless Chromium at DPR 2, without network throttling:

The measured gzip JS and CSS bundle sizes are below the limits in [PERFORMANCE_BUDGET.md](../../development/PERFORMANCE_BUDGET.md). A fresh, cache-disabled Chromium desktop navigation transferred 76,818 encoded bytes over 20 local responses, below the 800 KiB first-view budget; it had no failed or error responses and made no third-party requests. The single local shell-ready and LCP samples are also below the 2.5-second lab targets, but they do not validate the simulated 4G target because network throttling was not applied. An interaction-latency proxy was not measured.

| Sample | Shell-ready mark | Opening | Observed LCP | CLS | Frame timing | Long tasks |
|---|---:|---:|---:|---:|---|---:|
| 1440×900, normal CPU | 60.6 ms | 8,113.9 ms | 72 ms | 0 | median 16.7 ms, p95 16.7 ms, max 16.8 ms, 0 frames over 34 ms | 0 |
| 390×844, 4× CPU slowdown | 159.9 ms | 8,121.9 ms | 140 ms | 0.000053 | median 16.7 ms, p95 16.8 ms, max 33.3 ms, 0 frames over 34 ms | 1 |

Across ten opening-replay/Piano mount-dispose cycles, DOM nodes stayed at 1,517 and JavaScript event listeners at 309. Post-GC heap increased from 3,200,580 to 3,514,856 bytes, a 314,276-byte increase. This small, single-run sample is inconclusive about retention and is not a field-performance claim.

The separate 30-minute opening/Piano soak completed 146 cycles in 1,800 seconds with zero page errors. DOM nodes rose from 1,178 on the first sample, plateaued at 1,375 and finished at 1,365. JavaScript listeners rose from 151, plateaued at 169 and finished at 134. Post-GC heap rose from 2,726,500 to 3,580,988 bytes (+854,488 bytes); this upward trend is an unverified retention hypothesis, not proof of a leak. The soak did not count timers or object URLs.

## Remaining verification gaps

- Actual macOS Safari and physical iPhone, Android and tablet testing.
- Screen-reader smoke tests, 200% zoom, on-screen keyboard and physical touch/multitouch, camera and audio behavior.
- Hosted Vercel/Neon integration, real push delivery and deployment. No live target was authorized or used.
- The checked-in profiler and smoke script require F05 and F06 before their results can be trusted.
- The long soak records heap, DOM nodes, event listeners and page errors, but not live timers or object URLs; those resource-budget dimensions remain unverified. Repeat the soak after addressing the upward heap trend before treating the performance budget as fully accepted.
- Current workspace source revision and pre-existing dirty state cannot be verified because `.git` metadata is absent.
- The 14 E2E skips remain skipped by the configured browser matrix; Chromium-only paths were run where available, including appearance/backup and offline checks.

## Prioritized implementation roadmap

1. Fix F01 and F02, then rerun the affected tests in Chromium, Firefox and WebKit.
2. Fix F03 and F04 so the full browser suite is stable and green. Do not mask failures by weakening product assertions.
3. Fix F05 and F06, then rerun the profiler and live smoke check.
4. Run `npm run verify` and the complete three-engine `npm run test:e2e` after approved fixes.
5. Complete physical-device, actual Safari, screen-reader and hosted-service checks under the appropriate owner authorization.

**Final verdict: NO-GO.** Local build, privacy, integration and most browser checks passed, but confirmed product defects remain and the full E2E run is not green. No product modification, commit, push or deployment was performed.
