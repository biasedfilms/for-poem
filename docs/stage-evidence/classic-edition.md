# FP/OS Classic Edition

Base: For-Poem-FPOS-Remaster.zip. No existing apps, storage stores, sync endpoints or service worker architecture intentionally removed. 18 app IDs remain in the registry. The original Windows-inspired design request is interpreted as Windows 95/98 desktop mechanics, not an exact brand reproduction. No Microsoft icons, sounds or screenshots included.

## Implemented
- Wallpaper desktop with 18 direct launch shortcuts, responsive mobile scroll grid, compact credit, clock widget and companion.
- Start panel: searchable list, keyboard navigation, Escape, outside dismissal, desktop command, opening replay, About. Taskbar includes pinned launchers, running tasks, pressed active window state, desktop button, switcher and tray. Desktop click on current task minimizes it; second click restores it.
- Four pastel chrome themes and indexed wallpaper color grading; custom accent and imported wallpaper retained. Lavender is now a light pastel theme (intentional visual change). Mobile locale remains available in Settings.
- Shared original capybara vector across static art, companion, opening and games. Preserved pose names and accessory anchors; small eyes, rounded ears, barrel body, blunt nose, no tail. Added blink and fixed sleeping eye overlay. Mobile pet stays in safe area instead of being draggable across app shortcuts; desktop dragging retained.
- Five original sound patterns on shared Web Audio bus; default enabled for new preferences, existing explicit opt-out stays intact. No third-party audio. First sound requires browser-permitted interaction; automatic autoplay not forced. Rate limited; mute, zero volume and resume rejection handled.
- Start reveal, item cascade, desktop reveal, task feedback, blink and additional boot/arrival motion; existing lifecycle and reduced motion remain.

## References (visual grammar/anatomy only)
- https://www.t3.com/features/windows-95-to-windows-10-20-years-of-windows (desktop and menus)
- https://www.zisman.ca/simple95/ (desktop icons, Start menu and taskbar)
- https://animals.sandiegozoo.org/animals/capybara (anatomy)
- https://ielc.libguides.com/sdzg/factsheets/capybaras/characteristics (anatomy)
No external reference images downloaded into production source. The new vector and implementation were AI-assisted, not represented as human-only authored artwork.

## Verification (current environment)
PASS: 41 frontend unit tests (core, pet, backup, local-apps, arcade, motion-lifecycle, system-sounds); Node 22.16.0.
PASS: JS syntax, scoped model TypeScript, CSS parse, asset audit, capybara SVG rasterized and inspected.
BLOCKED: Browser navigation at 1366x900, 390x844, 320x720 using installed Chromium 144 returned ERR_BLOCKED_BY_ADMINISTRATOR before page load. No claim of screenshot, visual layout, accessibility, or interaction pass. New Playwright spec provided but not executed. Previous screenshots in docs are historical only.
BLOCKED/NOT RUN: Vite production build and full lint/service/E2E suite: required npm dependencies not installed; Node 22 does not satisfy the declared Node 24/26 engine. Backend integration and actual phone testing not performed.
Run on supported Node: npm ci, npm run verify, npx playwright install chromium firefox webkit, npm run test:e2e. Test real Safari/iOS, reduced motion, low quality, storage denial, keyboard focus and desktop layout before deployment.
