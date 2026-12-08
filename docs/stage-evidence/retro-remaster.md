# FP/OS retro remaster | 2026-12-07

This report supersedes prior visual evidence for the changed source. Earlier screenshots, performance figures, and release ledger entries are historical baseline evidence, not measurements of this remaster.

## Intent and scope

The supplied archive was extracted without changing the original. The requested 1984-inspired look was interpreted as an original warm 16-bit personal workstation, not a replica of a specific Microsoft release. The existing vanilla-first architecture, all 18 launcher entries (17 apps and the Music Box), 13 Arcade games, private storage schema, synchronization allowlist, API contracts, themes, and public/creator boundaries were retained. No external runtime dependency or tracking was added.

### Design and motion

- First launch: static pre-module splash, full-screen CRT-styled dialog, terminal messages, pixel landscape reveal, personal title, capybara arrival, gift, progress strip and desktop handoff. The cinematic timeline remains 7.8 seconds plus a 280ms exit, is immediately skippable, has an independent watchdog, and does not wait for image decoding. The meter represents elapsed choreography, not measured loading progress.
- Returning visitors and quick-start retain the original startup rules. Settings can replay the opening. Reduced motion completes without travel. Backgrounding dismisses the opening and cancels transient WAAPI transitions to settle cleanup promises.
- Original 16 by 16 app glyphs, four indexed-color wallpaper derivatives (original vectors retained), beveled surfaces, title bars, taskbar, retro input chrome, ambient pixel glints, staggered desktop and icon reveal, window enter/exit, toast and gift entrance. Custom wallpapers stay full resolution.
- Narrow touch layout, three-column grid at 350px and below, four-column grid above, landscape split, safe-area-aware system bars, 44px window controls, scrollable taskbar. No physical device or visual browser validation was possible in this environment.

### Defects addressed (source inspection)

1. Opening previously awaited an image decode promise before beginning. The new timeline runs independently and has a bounded fail-safe.
2. Mobile windows had `transform:none!important`, preventing transform-based navigation animation. Removed that override; mobile dimensions remain locked to viewport.
3. Backgrounding paused transient animations indefinitely, leaving a close/minimize promise pending until the page resumed. Backgrounding now cancels those animations, which settles their cleanup.
4. Low quality default durations were overridden by caller options; clamp duration and delay after spreading options.
5. Locale remount aborted the same listener controller used for dragging, permanently disabling drag/resize after changing language. Rebind handlers and isolate a stale async mount in a detached body; refresh control labels.
6. Locale change could leave the old brand button reference detached. Resolve the live button on onboarding completion; protect the onboarding submission against duplicate clicks.
7. Dock rebuild reset horizontal scroll during focus updates. Preserve its position.
8. Blocked IndexedDB upgrades could eventually open a connection after fallback had been selected. Close that late connection.
9. Window options summary could initiate a title drag. Exclude details controls; keep close cleanup if app disposal throws.

## Verification

| Gate | Status | Actual result |
|---|---|---|
| Available unit suites | PASS | 38 passed, 0 failed; 35 existing and 3 new motion-lifecycle cases under Node 22.16.0 |
| JS syntax | PASS | `node --check` on source and tests |
| Scoped typecheck | PASS | Global TypeScript `tsc --noEmit`, limited by existing tsconfig to core/model.js |
| Asset audit | PASS | `node scripts/audit.js assets` |
| Server unit suite | BLOCKED | `web-push` package unavailable; npm registry DNS failed |
| Full pinned dependency install and Vite build | BLOCKED | Node 22 available, project requires Node 24/26; registry.npmjs.org could not resolve |
| Browser / screenshot / axe / E2E | BLOCKED | Chromium returned ERR_BLOCKED_BY_ADMINISTRATOR on local preview; no new screenshots or visual pass claimed |
| Physical devices, live backend, PWA update and production performance | NOT RUN | Requires the target environment |

New browser regression cases are included for missing boot artwork and mobile viewport. They have not been executed here. Re-run the full clean install, verify, build, and Playwright matrix on a supported machine before deployment. The archive is source-only; no stale dist, dependencies or temporary test results are shipped. Original reference docs and historical screenshots remain for context.
