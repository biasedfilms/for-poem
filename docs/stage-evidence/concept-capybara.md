# Concept capybara update

Reference: user-approved For Poem / FP/OS concept board from the conversation. Relaxed Classic (B) is the default; Cozy Bulky (A) informs the seated variant; Onsen Capy (D) informs the bath prop. Existing adventure hat and accessories are retained, not replaced with new inventory IDs. Original AI-assisted vector artwork is drawn in the established 120 x 104 coordinate system. No source image pixels are distributed.

Scope: shared character SVG, static offline variants, seated geometry and accessory adjustments, expressions, bath and feeding artwork, and companion-only CSS. No persistence, application, navigation, or behavior changes. One new regression test and this report plus the asset register.

Verification:
- PASS: 55 frontend unit tests using Node 22.16.0 and explicit test file arguments (core, pet, backup, local-apps, arcade, motion-lifecycle, system-sounds, refinement, companion-edition).
- PASS: node --check on src JS; tsc --noEmit (existing scoped tsconfig); top-level companion CSS parsed by tinycss2; node scripts/audit.js assets.
- PASS: all 20 pose SVGs and all 20 individual wardrobe SVGs rendered via CairoSVG at widths 32, 64, 128, 256 (160 renders). Reviewed representative raster previews; this does not exercise CSS animations.
- NOT RUN: full production build, service tests, Playwright, actual touch/mobile or accessibility/performance tests. Dependencies are absent and Node 22 is below the declared project requirement. No zero-bug or browser compatibility guarantee.
