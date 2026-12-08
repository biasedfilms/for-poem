# For Poem release stabilization

**Scope:** Approved findings F01–F06; P01 limited to practical verification.  
**Environment:** Local macOS, Node 26.14.0, Playwright 1.65.2.  
**Safety:** Synthetic local data only. No hosted services, production data, commits, pushes, or deployment.

## Outcome

F01–F06 are implemented and verified. P01 received emulated responsive and touch-path checks only; physical-device verification remains open. The historical [pre-release audit](./pre-release-audit.md) remains unchanged.

**Release verdict: NO-GO.** The local code, build, privacy tests, disposable backend integration, and configured browser suite are green. Actual Safari, physical devices, assistive-technology checks, and authorized hosted-service verification remain unrun or unavailable. The observed heap trend is inconclusive, not a confirmed leak.

## Findings

| ID | Before | Change and after evidence |
|---|---|---|
| **F01** | Changing locale replaced the Notes/Journal mount and lost the selected-entry UI state. The saved body remained in local storage. | Selection is retained per database and store across remounts; pending edits flush before reload, and the editor restores focus/caret. Regressions cover saved and unsaved drafts, repeated locale changes, Journal separation, deletion, and close/reopen. The cross-engine targeted cases pass. The [post-remount Notes capture](./evidence/notes-after-locale-remount.png) shows the synthetic note still selected with its body intact. |
| **F02** | After Escape dismissed the native opening dialog, WebKit restored focus after the synchronous onboarding focus call, leaving the optional name field unfocused. | Onboarding completion now follows the dialog `close` event and focuses the field only if focus is still on `document.body`. Keyboard, pointer, reduced-motion, Tab-order, and focus-safety checks pass: 12 engine-cases across Chromium, Firefox, and WebKit. The [recaptured WebKit screenshot](./evidence/onboarding-focus-after-dismissal.png) shows the visible onboarding panel and focused field. |
| **F03** | Reduced motion completed the opening automatically, but the Arcade E2E setup still unconditionally tried to click “Skip opening.” | Setup now waits for either opening or welcome readiness and skips only when needed. The reduced-motion Arcade scenario passes in all three engines; its mobile locale path uses Settings, where the locale control is available. |
| **F04** | The Settings test waited on all animations in the full subtree and timed out, despite the Settings flow working independently. | Replaced the broad wait with bounded assertions for the selected theme and applied shell theme. The targeted theme, decoration, backup, and persistence case passes in Chromium. No Settings behavior was changed. |
| **F05** | The profiler could check for the welcome screen before cold-start UI existed, and its Piano selector also matched non-window controls. | Startup now waits for opening or welcome readiness; lifecycle checks target the actual app window and assert zero opening nodes/animations. The checked-in profiler completed desktop and throttled-mobile samples plus ten replay/Piano cycles. |
| **F06** | The live-server smoke expected “Applications” to be a heading, while the UI exposes it as a region. | The assertion now uses the accessible region. The smoke passes reload, Calculator persistence, Piano, and mobile navigation with no page errors, failed HTTP responses, or third-party requests. |

P01 remains verification-only. Emulated viewport checks do not substitute for physical-device testing.

## Modified files

- Product behavior: [src/apps/local-writing.js](../../src/apps/local-writing.js), [src/main.js](../../src/main.js), [src/systems/opening.js](../../src/systems/opening.js)
- Regressions: [tests/e2e/local-apps.spec.js](../../tests/e2e/local-apps.spec.js), [tests/e2e/motion.spec.js](../../tests/e2e/motion.spec.js), [tests/e2e/arcade.spec.js](../../tests/e2e/arcade.spec.js), [tests/e2e/desktop.spec.js](../../tests/e2e/desktop.spec.js)
- Verification tools: [scripts/profile-motion.js](../../scripts/profile-motion.js), [scripts/check-live-server.js](../../scripts/check-live-server.js), [scripts/soak.js](../../scripts/soak.js)
- Evidence: [Notes after locale remount](./evidence/notes-after-locale-remount.png), [onboarding focus after dismissal](./evidence/onboarding-focus-after-dismissal.png)
- Release records: this report and [docs/stage-evidence/ledger.md](../stage-evidence/ledger.md)

No product redesign, new runtime dependency, personal-content change, credit change, commit, push, or deployment was made.

## Verification

| Check | Result |
|---|---|
| `npm run verify` | **PASS**: lint, typecheck, 60 unit tests, production build, asset audit, and public-artifact audit. |
| `npm run test:e2e` | **PASS**: 145 passed, 14 skipped, 0 failed out of 159 tests across Chromium, Firefox, and WebKit (4.3 minutes). The skips are configured engine-specific cases; Chromium coverage ran for those flows. |
| `npm run test:privacy` | **PASS**: 5 tests, 0 failures. |
| `FOR_POEM_TEST_POSTGRES=1 FOR_POEM_TEST_BROWSER=chromium npm run test:integration` | **PASS**: disposable PostgreSQL, local HTTP, and Studio browser flow; 8 tests, 0 failures or skips. |
| `node scripts/check-live-server.js http://127.0.0.1:4373/` | **PASS**: no browser errors, failed responses, or external requests. |
| `node scripts/profile-motion.js http://127.0.0.1:4373/` | **PASS**: desktop and mobile samples, ten replay/Piano cycles, zero residual opening nodes or animations per cycle. |
| Targeted approved-finding regressions | **PASS**: F01/F02 across Chromium, Firefox, and WebKit; F03 across all three; F04 in Chromium. F05/F06 verified with the repaired tools. |
| 30-minute resource soak | **PASS with limits**: 146 cycles over 1,800 seconds, zero page errors. Object URLs stayed at 0, intervals at 2, timeouts at 1–2. DOM/listener counts peaked at 1,376/169 and finished at 1,366/134. Post-GC heap rose from 2,754,068 to 3,691,284 bytes (+937,216); the last two samples were essentially flat. This is not proof of a leak or proof that all resource types are leak-free. |

## Performance observations

The public-artifact audit reports gzip JavaScript at **44,576 bytes**, up **36 bytes** (+0.08%) from the audit baseline of 44,540 bytes. Gzip CSS remained **15,455 bytes**. These are build-size measurements, not user-perceived performance changes.

Fresh single-sample profiler results on local headless Chromium, DPR 2, without network throttling:

| Sample | Shell ready | Opening | LCP | CLS | Frame timing | Long tasks |
|---|---:|---:|---:|---:|---|---|
| Desktop, 1440×900 | 60.2 ms | 8,116 ms | 72 ms | 0 | p95 16.8 ms; max 16.8 ms | 0 |
| Mobile viewport, 390×844, 4× CPU | 214.3 ms | 8,118.6 ms | 176 ms | 0.000053 | p95 16.8 ms; max 33.4 ms; 0 frames over 34 ms | 1 × 76 ms |

The audit's earlier single samples were 60.6 ms desktop / 159.9 ms mobile shell-ready and 72 ms / 140 ms LCP. The desktop samples are similar; mobile values varied. Single runs are insufficient to attribute a performance change. Across the new ten-cycle sample, DOM nodes and JS listeners stayed constant at 1,512 and 296; post-GC heap increased by 410,664 bytes. This short-run heap rise and the longer soak trend remain inconclusive.

## Remaining issues and roadmap

1. **Physical and platform verification:** test actual macOS Safari, iPhone, Android, and tablet layouts, touch, safe areas, orientation, zoom, and on-screen keyboard. Emulation is not equivalent.
2. **Accessibility:** complete screen-reader and assistive-technology checks; automated axe and keyboard coverage do not replace them.
3. **Hosted services:** verify the authorized Vercel/Neon environment, real push delivery, and deployment only with owner authorization. No production service was used here.
4. **Resource trend:** repeat the soak on the release candidate and investigate heap retention if it persists. Current evidence does not establish a leak.
5. **Source traceability:** this workspace has no Git metadata, so its original revision and pre-existing dirty state cannot be established.

The 14 E2E skips are recorded as skips, not passes. No changes were made to bypass or weaken assertions. All 17 applications, Music Box, all 13 Arcade games, personal-content boundaries, artwork, visual direction, and credits remain in scope and unchanged.

**Final verdict: NO-GO pending the remaining release gates above.**
