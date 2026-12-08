# Verification matrix
Record browser/OS/version/date, actual vs emulated hardware, command and evidence. Playwright WebKit is not physical Safari. Use current modern browsers and graceful fallback, never claim untested universal support.

| Target | Checks |
|---|---|
| Chromium desktop | all apps and games, keyboard/mouse, persistence, PWA, admin |
| Firefox desktop | core flows, input, audio, storage, offline/fallback |
| WebKit automation | core flows, responsive and storage regression |
| macOS Safari actual | audio, drag, camera, installation where supported, performance |
| iPhone Safari and installed PWA | touch, safe area, rotation, multitouch piano, offline and push when supported |
| Android Chrome and installed PWA | touch, keyboard, rotation, camera, offline/push |
| Windows Edge/Chrome | resize, keyboard, high DPI, installation |
| Tablet | 768/820/1024 widths, landscape, touch/mouse |
| Low-power | throttling plus physical modest device if available, adaptive quality |
| Accessibility | keyboard only, screen reader smoke, contrast, zoom, reduced motion |

Viewports 320x568, 360x640, 390x844, 430x932, 844x390, 768x1024, 1024x768, 1280x800, 1440x900, 1920x1080; DPR 1/2/3, 200% zoom, keyboard open. Capture real rendered screenshot baselines for each shell, theme, gift stage and app/game; inspect manually. Unit tests: calculator parser, pet FSM, clock, FS cycles, reward idempotency, game mechanics, localization, schemas, crypto and merge. Integration: storage migrations, lifecycle, audio, SW, DB transactions, auth, sync, push. E2E: acceptance scenarios, network privacy canaries, actual UI interactions. Security: dependency audit, malicious inputs/import, CSP, secret scans, private cache, role checks. Use only safe test fixtures and disposable DB. Test clean checkout. Never remove tests merely to pass or label mocked external service as live.
