# Arcade: 13 finished games
No clone assets, no gambling, no coercive mechanics. All games have instructions, real win/finish or satisfying sandbox loop, pause, restart, keyboard/touch controls, local save or high score, reduced motion alternative, audio toggle, cosmetic rewards and graceful exit. Use fixed-step sim where physics matters. Each initial release has enough content to demonstrate replayability, not a single screen. Shared Garden, wardrobe and room services avoid duplicate contradictory state.

| Game | Core loop and minimum content | Controls and verification |
|---|---|---|
| Fishing | Cast, observe bite, time reel, catch species, collection. 3 ponds, 12 fish, 3 rod styles. No monetization. | Tap/key cast/reel; bite cue visual+audio, predictable seeded test, catch/fail/collection persistence. |
| Dress-up | Preview and equip hats, bows, outfits, toys; 20 initial items across slots. Free starter selection plus cosmetic unlocks. | Pointer/touch or list/keyboard; layered anchors, preview cancellation, equip updates desktop. |
| Café | Take orders, assemble drinks/desserts with ingredients, serve, collect recipes/decor. 8 recipes, 3 customer types, relaxed mode without timer. | Select/drag or keyboard; valid recipe, mistake recover, order completion, recipe unlock. |
| Gardening | Plant, water, harvest, arrange, decorate; use Garden shared data with 8 flower types, 2 layouts. | Accessible grid selection and keyboard; elapsed growth bounds, no plant death, harvest idempotency. |
| Rhythm | Tap note lanes to original melodies; 3 original charts, 2 difficulties, practice and calibration. | Keyboard/touch, audio clock scheduling, visual cues, pause/resume without timing drift, no copyrighted songs. |
| Runner | Jump/duck over cute obstacles, collect treats; 3 environment palettes, seeded endless path and practice. | Space/tap plus duck; collision, restart, score, deterministic obstacle spacing, no impossible segment. |
| Adventure | Explore small illustrated maps and solve noncombat environmental puzzles; 3 levels with 2+ puzzles each. | Arrows/touch control, hint and reset; solvable puzzles, checkpoint restore, accessible hints. |
| Merge | Drop and combine objects of matching tiers, 8 tiers, physics and sandbox/practice. | Aim/drop with keys/touch; deterministic merge, stable collision, bounded objects, end/restart, no paid mechanic. |
| Room decorating | Move/rotate furniture, choose wallpaper/floor, 2 room layouts, 20 furniture/decor items. Uses shared catalog. | Drag or select/move buttons, collision/placement rules, undo, save, reset confirmation. |
| Jigsaw | 6 original illustrations, 3 puzzle sizes (e.g. 12/24/48), snapping, hints and save/resume. | Drag or select/place, keyboard grid, solved detection, rotation optional, no lost pieces after resize. |
| Post Office | Deliver mail to NPCs via clues, route puzzles and sorting; 6 levels with clear completion and hints. | Navigate/tap, accessible clue text, reject wrong delivery gently, finish and reward. |
| Hot Springs | Arrange baths, temperatures, towels, floating oranges; 3 bath layouts, 12 objects, comfort sandbox. | Place via drag/list, reversible changes, safe temperature represented abstractly, save/reopen, no countdown. |
| Flower Shop | Arrange bouquets with 8 flowers, 4 wrapping styles and 6 ribbon colors; optional order challenges and PNG export. | Drag or move controls, layer/order, clear confirmation, export and completed order. |

## Shared game framework
Game registry {id, titleKey, inputModes, loader, version, rewardRules}; game session start/pause/resume/reset/dispose; state serialize/validate/migrate; canvas coordinate adapter; audio/motion services; score with bounds; deterministic seed for tests. No game should monopolize global keyboard or sound. Pause on background/close; persist meaningful checkpoint or result. Local state never trusted as security authority; sync ciphertext data validated after decryption. Use bounded frame time, collision broadphase for merge, time-independent score, cap particle counts.

## Definition of playable
For each game, test first-time instructions, meaningful actions, complete a full loop, failure/recovery where applicable, reward claimed once, resume/reload, narrow mobile, keyboard, audio/reduced motion, pause and cleanup. Verify actual rendered footage or screenshots in both shells. A stub, menu, cloned template or empty map fails. Content counts are delegated release targets, adjust upward or equivalent only with documented rationale, never quietly remove game.
