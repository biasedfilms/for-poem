# Design system
Initial tokens are proposed starting points, refine via actual contrast and art tests. Shared spacing: 4, 8, 12, 16, 20, 24, 32, 48 px. 1 px borders, 6/10/16 px radius roles (controls/windows/objects), subtle layered shadow. Use CSS custom properties for all themes: surface, elevated, text, muted, border, accent, accent-ink, focus, danger, selection, wallpaper scrim, shadow, motion scale. Never encode state by color alone.

| Theme | Background | Surface | Accent | Text |
|---|---|---|---|---|
| Blush | #F2DCE4 | #FFF7F5 | #B35277 | #352A32 |
| Milk Tea | #E7D7C5 | #FFF8EE | #8A5A45 | #392D25 |
| Lavender Night | #282438 | #373249 | #E4B5E8 | #FBF4FF |
| Garden | #D9E6D4 | #F8FAF1 | #456E50 | #26372A |

Validate normal text contrast >=4.5:1, large text and meaningful controls >=3:1; adjust tokens as needed. System font stack or locally hosted licensed typeface, restrained serif for letter stationery. No remote font dependency. UI density 13-16px desktop, >=16px form text on touch, clear labels; touch targets preferably 44x44 CSS px, never tiny isolated controls. Respect text zoom, forced colors, screen reader names and reduced motion. Use native input where possible.

## Component contract
Button: default/hover/pressed/focus/disabled/busy. Window: title, icon, controls, active/inactive, menu, content, resize handles. Dialog: focus containment, Escape, return focus. Toast: nonblocking, accessible live region, limited frequency. Tooltip: nonessential, keyboard accessible. Menu: arrows/Escape, viewport-aware, outside click. Empty/error/offline/loading states: honest short copy and actionable recovery. Do not create decorative buttons. Desktop and mobile navigation use same route/app registry, semantic names, state and icons. Avoid hover-only interactions.

## Personalization
Save stable preference IDs, not raw CSS/HTML. Theme presets plus validated custom palette with contrast check; local custom wallpaper and decoration assets excluded from sync. Icons reorder with drag and keyboard move; safe reset. Dock/taskbar pin/unpin/reorder; widgets clock, calendar preview, pet mood, focus and weather with privacy-respecting display. Decorations/stickers draggable with rotation/scale limits; no overlap traps. Custom cursor themes respect native text/resize cursors, hide custom cursor on touch. Startup animation presets, skip/replay; sound packs and volume. Room furnishings share catalog with games; accessories equip consistently. Reset each category separately, export first, confirm destructive action. Four day phases plus automatic/manual appearance.

## Localization
EN and ID complete dictionaries, stable message keys, parameters and plural handling via Intl. Locale toggle reachable before boot and throughout settings; default browser language if supported, English fallback. Set document lang, format times/dates/numbers per locale, no mixed untranslated copy. Content authored as natural bilingual variants, not word-by-word translation. User-entered text stays unchanged. Automated parity and no missing key test. Use context-specific Indonesian phrasing; avoid forced slang and cheesy romance.
