# Companion artwork revision

Base: Companion Edition. User supplied a reference image showing warm orange capybara stickers with wide cocoa muzzles, small high ears, calm eyes and short paws. The supplied illustration is not packaged. New AI-assisted vector shapes use the reference as art direction, not imported pixels or traced outlines. No external media or runtime dependency added.

## Scope
- Shared mascot geometry redesigned; all saved accessory IDs retained. Head/ear, paw, coat, toy, bow and hat layers updated to the new silhouette. Static SVG is regenerated from the shared source, with a separate rainbow/cloud sticker for the existing optional Capybara decoration.
- Small expressive eyes, closed action expressions, separate ear twitch and footstep motion, watermelon snack and gift attached to the moving rig, heart pair, dance notes, wardrobe sparkles, sniff lines. Low-quality and reduced-motion handling preserved; no new timers or layout animation.
- Invalid toy slot no longer suppresses the fallback play prop. Initial care mount records the SVG cache key to avoid recreating identical SVG immediately. Nested toy transform separates position from its wiggle animation.
- Existing OS layout, widgets, app registry, game mechanics, backend, storage schema, unlocks and privacy settings unchanged. The only main.js change is the path of the optional sticker image. Existing art scales with unchanged viewBox across device layouts. No newly requested external service.

## Evidence
PASS: 54 frontend unit tests (52 prior plus two regression tests), JavaScript syntax, scoped TypeScript check, CSS parsing, asset audit. Rendered all 20 wardrobe items and 20 pose outputs plus full outfit and rainbow decoration through CairoSVG. Also rendered the two static assets at 32, 64, 128 and 256 pixels. Contact sheet: screenshots/capybara-sticker-art.png. Static art review is not a browser animation test.
BLOCKED: npm ci --offline --ignore-scripts failed ENOTCACHED (yocto-queue); Node 22.16.0 vs required Node 24/26. Chromium headless local SVG navigation produced no usable DOM output within 10 seconds. Production build, full lint, backend integration, browser E2E and real-device performance not verified. No zero-bug or measured FPS claim. Run npm ci, npm run verify and npm run test:e2e on supported Node before release.
