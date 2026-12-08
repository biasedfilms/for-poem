# Companion Edition

Base: FP/OS Refined Edition. Preserve existing applications, progression, private data and Classic shell. No runtime dependency or database schema changes.

## Art direction and provenance
- Kawaii reference: https://www.etsy.com/market/kawaii_capybara_wallpaper (round body, blush, expression).
- Cartoon proportions: https://clipart.world/capybara-clipart/capybara-clipart-free/.
- Pastel reference: https://www.canva.com/ja_jp/illustrations/s/capybara-illustration/.
- Anatomy: https://animals.sandiegozoo.org/animals/capybara and https://www.pbs.org/wnet/nature/blog/capybara-fact-sheet/.
- References used for visual direction only; no third-party illustration copied or distributed. New editable, AI-assisted SVG is shared across desktop, wardrobe, games, onboarding and boot.
- High ears and eyes, blunt muzzle, rounded torso, small paws, layered garment silhouettes, toy position within viewBox, independent ground shadow, expression marks. Twenty existing wardrobe items retain IDs and unlock rules.

## Engineering changes
- Twenty pose definitions including new stretch and sniff. Expression, breath, head tilt, hearts, dreams and toy motion. Explicit actions supersede ambient movement and held state; duplicate carries rejected. Pointer release and cancellation clean up; hidden pages and suspended windows reset care state.
- Care and Wardrobe share a local write queue. Prevent duplicate equip submissions, commit before displaying success, preserve newer previews, reject malformed or wrong-slot outfit IDs. Separate mounting containers isolate stale async tab mounts. Cross-tab and sync races are not exhaustively verified.
- Desktop shelf with companion, focus and garden shortcuts. Date setting keeps date and shelf; Companion shelf is an explicit option. Notes count and Garden selectable widgets, optional Capybara sticker. No private note text displayed or transmitted. Existing widget choices preserved. EN/ID strings provided.
- CSS transform/opacity motion, no animation library, low quality and reduced motion guards. Shelf layout uses three compact columns on portrait mobile and a narrow side column in short landscape. Layout intent has not been confirmed in a browser. System pet chime uses existing mute and volume controls.

## Verification
PASS: 52 frontend unit tests (47 existing and five new), scoped TypeScript check, JavaScript syntax check, CSS top-level syntax parse, asset audit. New tests cover all 20 wardrobe items, all 20 pose structures, static/runtime SVG parity, duplicate hold and action interruption, queue recovery, widget choices and note privacy.
PASS: static SVG render inspection for idle, equipped, sleep and happy. This is artwork verification, not full UI rendering.
BLOCKED: npm offline install (ENOTCACHED for yocto-queue), Node 22 environment vs project 24/26 requirement. Production build, lint and backend integration not run. Chromium browser smoke navigation blocked by ERR_BLOCKED_BY_ADMINISTRATOR. Added Playwright regression for viewport, outfit, and action changes; not executed. No measured FPS or verified real-device performance. No claim of bug-free production readiness.
