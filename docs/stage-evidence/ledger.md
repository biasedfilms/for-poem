# For Poem release ledger

Checked 2026-12-07 in Asia/Makassar. macOS 27.2.1 arm64, Node 26.14.0, npm 11.21.3, Playwright 1.65.2 and PostgreSQL 18.7. The current source baseline is commit `a9c1be2`. The resource soak below used `fc5c7d4`, before the isolated Files transaction and byte-storage corrections. All original build-kit files were preserved in `ace8355`. Local author and committer are Mikael Kalesaran.

**Release status remains unapproved.** PASS below applies to the named observed check. Full stage acceptance also includes the open checks recorded here and in the detailed records. The application runs locally with all 17 apps, the additional Music Box and all 13 Arcade games.

## Stage gates

| Stage | Requirements | Gate status | Evidence and remaining checks |
|---|---|---|---|
| 00 | R04.01, R04.10-11 | PASS | Toolchain inspected, pinned lockfile, threat model, original asset register, research and test harness. Two reference sites could not be retrieved and are recorded in research.md. |
| 01 | R01.06, R02.08-09, R04.03 | PASS | Core geometry and preferences tests. Browser eight-window move, resize, maximize, minimize, restore, locale persistence, 320px navigation and browser back. WebKit native push lookup regression reproduced, fixed and rerun. |
| 02 | R01.01-08, R02.01-07, R03.12, R04.13 | PASS | Gift unwrap, wind/play, note, keep, close/reload and replay. Four themes through real Settings, keyboard decoration arrangement, persisted shell, reduced motion and no critical automated axe issues. Original art and melody. |
| 03 | R02.03, R03.02, R03.09 | NOT RUN | PASS for pet transition tests, care rendering, wardrobe persistence, shared garden/room, bounded ambient climbing and resize release. The 18-pose review sheet was inspected. Full long-absence, pointer-cancel and every interruption combination remain outside the browser run. |
| 04 | R03.01, R03.06-08, R04.03 | NOT RUN | PASS local organizers smoke, backup category round trip, domain validation, literal input, quota recovery, cross-tab preferences, IndexedDB upgrade preservation, atomic duplicate-name rejection and private canaries. Remaining app-specific acceptance paths are listed in local-apps.md. |
| 05 | R03.01, R03.03, R03.10 | NOT RUN | PASS local creative-app smoke, chord/release, 16-key interaction, music queue, drawing recovery, simulated camera termination, focus and consented weather. Hardware audio, physical camera and additional failure-path coverage remain. |
| 06 | R03.04-05 | PASS | All 13 implemented titles, required content inventory, model tests, desktop/mobile loops, shared state, reset/reward idempotency, three-engine matrix and all-13 offline opening. See arcade.md. |
| 07 | R03.07, R04.02-04 | BLOCKED | PASS disposable PostgreSQL and real local HTTP/Studio, role checks, CSRF, publication, invites, rollback, encrypted sync conflicts, corruption and remote deletion. Hosted Vercel/Neon verification needs an authorized target and provider configuration. |
| 08 | R04.08 | NOT RUN | PASS installable manifest and icons, versioned worker, explicit Arcade download, Chromium offline reload and private path exclusion. PASS Chromium waiting-worker upgrade with local data retained, and failed-install recovery to the active shell. Hosted install and real push delivery remain. |
| 09 | R04.06-07, R04.09 | NOT RUN | PASS local screenshots and viewport fit. Two implementation snapshots completed 30-minute soaks. The later one completed 133 cycles with zero page errors and bounded sampled listener counts. Single throttled lab sample recorded. Physical-device and screen reader checks remain release gates. The byte-storage and Files corrections received the full browser regression suite. The desktop widgets read saved focus, calendar, pet and weather state locally, with a focused timer-widget check. Their exact revision did not repeat the 30-minute resource test. |
| 10 | R04.05, R04.12 | BLOCKED | PASS source/bundle pattern audit and local production build. Vercel configuration and maintenance guide exist. Clean-checkout results are recorded below. Public push, hosted preview and production deployment require the owner's actual authorization and target access. |

## Commands and evidence

- `npm run verify` runs lint, core model type checking, unit tests, build and asset/public audits. Its latest output is retained during this session in `/tmp/for-poem-verify-final.log`. Type checking currently covers `src/core/model.js`. Other JavaScript receives lint and runtime coverage.
- `npm run test:e2e` runs the local production build through Chromium, Firefox and WebKit. Intentional skips cover Chromium-only camera/audio, offline pack, appearance/download and companion geometry scenarios. The locale, mailbox, shell and Arcade cases run on all three engines. Latest output is in `/tmp/for-poem-e2e-final.log`.
- `FOR_POEM_TEST_POSTGRES=1 FOR_POEM_TEST_BROWSER=chromium node --test tests/service*.test.js tests/backup.test.js` passed 18 tests. The database and credentials were temporary. Genuine push transport was replaced by an injected delivery fixture. See services.md.
- `node scripts/soak.js http://127.0.0.1:4379/ 30` completed 146 cycles over 1,800 seconds on the earlier December 6 build. Raw samples are in soak.jsonl. Post-GC heap moved from about 2.57 MB to 3.23 MB. Most sampled DOM/listener counters stayed at 1,760/114 and finished at 1,629/85. This measures sampled browser resources and does not prove every resource type is leak-free.
- The single Chromium lab sample in performance.json used a 390×844 viewport, DPR 2, 4× CPU slowdown, 150 ms network latency and 200,000 bytes/s download. Usable shell mark was 925 ms, observed LCP 1,168 ms and observed CLS 0. These are local lab observations from an earlier uncommitted snapshot, before the storage and widget refinements, and have no field-telemetry source.
- Initial compressed JavaScript and CSS sizes are printed by `npm run audit:public`. The final source audit checks generated artifacts and common credential patterns. It complements manual safe-demo content review and does not establish that every possible secret format is detectable.

## Visual and device matrix

| Target | Status | Evidence |
|---|---|---|
| Headless Chromium 159.0.8154.6, local Mac | PASS | Full local apps, shell and Arcade scenarios; core axe, four-theme checks, simulated camera and offline pack. |
| Playwright Firefox 159 | PASS | Shell, Arcade, locale draft and mailbox cases. |
| Playwright WebKit 27.2 | PASS | Shell, Arcade, locale draft and mailbox cases. Native unavailable-push lookup was isolated and fixed. |
| Chromium at 320, 390, 820, 1440 CSS pixels | PASS | Shell and document widths matched the viewport. Screenshots in screenshots/. |
| Actual macOS Safari | BLOCKED | Local preview opened, but scripted interaction was blocked because Allow JavaScript from Apple Events is disabled. The setting was preserved. Automated WebKit evidence is separate. |
| Physical iPhone / Android / tablet / Windows | NOT RUN | No target device session was used. |
| Physical camera, multi-touch piano, audio latency | NOT RUN | Camera stream was simulated and touch/layout were emulated. |
| Live push and hosted deployment | BLOCKED | No authorized live target or push enrollment was configured. |

## Decisions and release hold

The implementation uses original SVG artwork, native modules and browser APIs. The frontend has no third-party runtime package. PostgreSQL and Web Push dependencies are server-only. Local imports are retained on-device. Weather uses an explicitly chosen city. Private recipient text is delivered through the authorized backend, with no read receipt. Public starter material contains no actual private letters or media.

The full release remains on hold until the NOT RUN and BLOCKED gates above have evidence. The additional acceptance checks in local-apps.md are part of that hold. Hosting credentials, actual recipient content, public source publication and deployment were outside the authorized local implementation.

## Final local regression results

- PASS on `a9c1be2` for `npm run verify`, with 40 unit tests and zero failures. Initial gzip sizes were 35,262 bytes of JavaScript and 6,197 bytes of CSS. The complete core cache contained 585,626 raw bytes across 45 unique files, including legal notices, with 185,647 bytes when each file was individually gzipped. The optional Arcade code pack was 64,940 raw bytes.
- PASS for `npm run test:e2e`, with 85 passed, 14 intentionally skipped and zero failed across Chromium, Firefox and WebKit. Additional cases covered all 3 Adventure maps, all 18 Jigsaw boards, Gallery batch import/album mutation, Journal delete/reload, calendar year/DST boundaries, Files subtree/cycle/collision behavior, music codec/offline recovery, quota retry, database upgrade and worker installation recovery.
- PASS for `FOR_POEM_TEST_POSTGRES=1 FOR_POEM_TEST_BROWSER=chromium node --test tests/service*.test.js tests/backup.test.js`, with 19 tests and zero failures.
- PASS for the later 30-minute soak on `fc5c7d4`, 133 cycles, zero page errors. Raw samples are in soak-final.jsonl. Post-GC heap began at 2,618,104 bytes and finished at 3,273,216 bytes. Most sampled DOM/listener counters stayed at 1,794/127, with a transient listener count of 167 during activity, and finished at 1,650/98. This was completed before the later storage corrections, which were verified with the full functional matrix.
- Screenshots include each app at 1440 and 390 CSS pixels, desktop and mobile contact sheets, and the 18 character poses. These are safe empty or starter states. They were visually inspected.

The Files regression was reproduced before correction. A single IndexedDB read/write transaction now validates sibling names, ancestry and stale edits before writing. The WebKit import failure was isolated to native Blob/File persistence. Local media now uses an internal byte representation with Blob reconstruction at the storage boundary. Existing stored Blob records remain readable.

## Clean-checkout confirmation

PASS for a separate local clone at source revision `a9c1be2`, with `npm ci --ignore-scripts`, `npm run verify`, and `npm run test:e2e`. The install completed without reported vulnerabilities. Verification passed 40 unit tests, lint, the scoped type check, production build, asset audit and public-artifact audit. The clean-clone browser run completed 99 cases with 85 passed, 14 intentionally skipped and zero failures. Logs for this session are `/tmp/for-poem-release-install.log`, `/tmp/for-poem-release-verify.log`, and `/tmp/for-poem-release-e2e.log`. The source clone was `/var/folders/v0/fkjr3_zn2fs4x878pxjb4pj80000gn/T/for-poem-release-0lqpOK`.

The 14 skips cover camera/audio playback, pack/update lifecycle, appearance/download and companion/widget checks assigned specifically to Chromium. The cross-engine shell, game-content, local import, storage recovery, migration and stale-tab cases ran in all three engines. Additional PostgreSQL integration verification used the explicit disposable-database flag and completed 19 service/backup tests successfully. No hosted deployment verification is included in these local results.

## Pre-release audit (2026-12-08)

See the detailed [pre-release audit report](../audits/pre-release-audit.md) and its linked synthetic browser evidence. This audit was inspection-only: no product source, personal content, commit, push or deployment was changed. The workspace has no Git metadata, so its original dirty state and source revision remain unknown.

- PASS `npm run verify`: lint, typecheck, 60 unit tests, production build, asset audit and public-artifact audit. Initial gzip JS 44,540 bytes and CSS 15,455 bytes.
- PASS `npm run test:privacy`: 5 tests.
- PASS disposable PostgreSQL plus Chromium Studio integration: 8 tests.
- FAIL full `npm run test:e2e`: 144 tests, 122 passed, 14 skipped, 8 failed across Chromium, Firefox and WebKit. Confirmed user-facing findings F01/F02 and test issues F03/F04 are detailed in the report.
- PASS focused responsive/capybara and offline checks; axe, synthetic-data privacy flows and capybara wardrobe exercise results are recorded in the report.
- PASS 30-minute opening/Piano soak: 146 cycles, zero page errors; listeners/DOM stabilized, post-GC heap rose by 854,488 bytes. Timer and object-URL growth were not measured.
- PASS fresh desktop navigation transfer sample: 76,818 encoded bytes over 20 local responses, no failed responses and no third-party origins.

**Audit verdict: NO-GO.** Address F01 and F02, stabilize F03/F04, repair the F05/F06 audit tools, then complete the documented physical-device and hosted-service gaps before release approval.

## Retro remaster checkpoint (2026-12-07)

See [retro-remaster.md](retro-remaster.md) for current source changes and actual verification. The previous clean-source/browser evidence above applies to the original revision, not the remastered source. Full release remains unverified.

## Approved findings stabilization (2026-12-08)

See the [release stabilization report](../audits/release-stabilization-report.md). The historical pre-release audit above records the original failures and remains unchanged. Approved findings F01–F06 are implemented and verified; P01 received emulated responsive checks only.

- PASS `npm run verify`: lint, typecheck, 60 unit tests, production build, asset audit and public-artifact audit.
- PASS `npm run test:e2e`: 145 passed, 14 skipped, 0 failed across Chromium, Firefox and WebKit.
- PASS `npm run test:privacy`: 5 tests.
- PASS disposable PostgreSQL and Chromium Studio integration: 8 tests, 0 failures or skips.
- PASS repaired live-server smoke and motion profiler on the fresh local production preview.
- PASS 30-minute resource soak: 146 cycles, zero page errors; object URLs 0, intervals 2, timeouts 1–2. The post-GC heap increase is inconclusive and remains under observation.

**Release status: NO-GO.** Actual Safari, physical devices, assistive-technology checks, hosted-service verification and release-candidate resource validation remain open. No commit, push or deployment was made.
