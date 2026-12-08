# Stage 06 Arcade evidence

R03.04, R03.05 and A06. Checked 2026-12-07 on macOS 27.2.1 arm64 with Node 26.14.0, npm 11.21.3 and Playwright 1.65.2.

## Content inventory

| Game | Implemented content |
| --- | --- |
| Pond Fishing | 3 ponds, 4 fish per pond, 12 fish in the collection and 3 rods with different reel windows. A seeded cast favors uncollected fish from that pond. |
| Dress-up | 20 items across 4 slots, with 12 starters and 8 unlocks. Preview, cancel, remove and equip use the same outfit as the companion app and desktop. |
| Café | 8 recipes, 10 ingredients, 3 customer types and 2 service modes. Relaxed service has no timer. Served dishes fill the recipe book. |
| Gardening | 8 starter flower varieties, 2 beds with 8 and 15 cells, 4 decorations and a vase for up to 6 cuttings. Growth survives a clock rollback and beds share data with Garden. |
| Rhythm Room | 3 original tunes, 2 difficulties, 4 lanes, practice, 4 calibration beats and manual timing adjustment. Gentle charts have 16, 20 and 18 taps. Bright charts have 21, 27 and 24. |
| Orchard Run | 3 trail palettes, 2 obstacle types, seeded spacing, biscuits and practice. A checkpoint rolls to another bounded coordinate segment, keeping the same course and pace. |
| Pocket Adventure | 3 illustrated 6 × 4 maps. Each has 2 required environmental interactions, a decoy, an exit, a hint and a local checkpoint. |
| Orchard Tray | 8 fruit tiers, a 28-piece cap and a practice tray that clears space as needed. Matching items merge and the result can fall into another item. |
| Room Decorating | 2 layouts with 15 and 24 squares, 21 furnishings, 4 wall finishes and 3 floors. Supports move, rotate, undo, confirmed clearing and shared storage with the companion room. |
| Jigsaw | 6 original illustrations at 12, 24 and 48 pieces, for 18 independent saved boards. Supports drag, select and place, reference and fit hints. |
| Post Office | 6 envelopes, 6 mailbags and 6 recipients. The first envelope introduces sorting. The next five require a route stop. |
| Hot Springs | 3 bath layouts, 12 objects and 3 abstract water temperatures. Layouts keep separate placements. The comfort checklist guides untimed play. |
| Flower Shop | 8 flowers, 4 papers, 6 ribbon colors, 4 orders and a free arrangement mode. Reordering changes the bouquet layers. PNG export runs on the device. |

The 13 games are available on first launch. Each has a deterministic first-completion cosmetic. Progress reset leaves the collection available. The collection lets the player hide unlock messages or try locked cosmetics in sandbox. The three shared editors use the same underlying state in both entry points.

Arcade illustrations, accessory shapes and the three tunes are original For Poem assets authored in source. Runtime rendering uses local SVG, DOM and Web Audio. The Rhythm Room schedules notes relative to the audio clock. Fixed-step games stop their animation frames when paused or disposed. [Web Audio specification](https://www.w3.org/TR/webaudio/) and [HTML animation-frame specification](https://html.spec.whatwg.org/dev/imagebitmap-and-animations.html), checked 2026-12-06.

## Release checks

| Result | Check | Observed evidence |
| --- | --- | --- |
| PASS | `node --test tests/arcade.test.js` | 17 passed, including all 12 fish, three solvable adventure maps, independent larger jigsaw saves, merge stability for a matching pair, and continuous Runner checkpoint rollover. |
| PASS | `npx eslint src/games src/apps/arcade.js tests/arcade.test.js tests/e2e/arcade.spec.js` | Exit 0. |
| PASS | `npm run build -- --outDir /tmp/for-poem-arcade-gate --emptyOutDir` | Production bundle and service worker generated. The optional Arcade pack contains 65,003 bytes raw and 25,624 bytes gzipped, excluding shared core assets. |
| PASS | `npm run test:e2e -- arcade.spec.js` | The equivalent focused command used an isolated production preview on port 4381. All 9 cases passed on each of Chromium, Firefox and WebKit before the Runner rollover fix. After that fix, 25 passed and 2 Rhythm tests failed when real time slipped between simulated keystrokes under host load. The focused rerun with the clock frozen between inputs passed all 3 engines at 16 of 16 hits each. The matrix covers all 13 titles at desktop and 320 CSS pixels, cross-app saves, Bahasa Indonesia, reduced motion, pausing, sound control, reset and replay without a duplicate fishing cosmetic. |
| PASS | Chromium production offline | After downloading the Arcade pack and reloading offline, all 13 boards opened, a jigsaw piece snapped and no page errors were reported. |
| PASS | Chromium Axe at 320 CSS pixels | All 13 initial boards returned zero violations when scoped to the Arcade interface. |
| PASS | Chromium visual inspection | Inspected desktop Arcade and a populated bath at 1512 × 900, and the bouquet editor at 320 × 740. Local captures are in `/tmp/for-poem-arcade-evidence`. |
| NOT RUN | Physical devices and sound | The browser widths and reduced motion were emulated. Physical touch, screen readers, actual audio output, and device-level rhythm latency were outside this run. |
| NOT RUN | Full coverage of optional branches | All titles were exercised. The expanded matrix now completes all 18 jigsaws and all three Adventure maps through their UI. It does not reach the highest merge tier, solve every possible order, or test pause, reward replay and offline completion on every title. |

## Scope limits

- Arcade rewards use hats, bows, clothes, toys and furniture. Wallpaper, pointer, sound and melody selections are managed by their shell or music surfaces.
- Garden exposes all 8 starter seed varieties continually. It has no finite seed stock to replenish.
- The Arcade decoder starts a fresh game when a record has an unknown schema version. This is the first saved-game format, so there is no older game schema fixture to migrate.

The expanded `tests/e2e/arcade-content.spec.js` passed all three Adventure maps with hard-reload recovery and all 18 Jigsaw boards with independent save restoration in Chromium, Firefox and WebKit.
