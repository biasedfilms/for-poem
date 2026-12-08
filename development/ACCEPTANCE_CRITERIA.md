# Release acceptance matrix
All criteria in individual specifications are mandatory. P0 privacy/security/data-loss issues and P1 broken required features block full release. Report actual evidence and missing hardware honestly.

| Gate | Requirements | Evidence |
|---|---|---|
| A01 | R01.01-08, R02.04, R04.13 | Boot, personalized welcome, gift, credits, bilingual tone, no invented memories |
| A02 | R02.01-02, R02.05-10, R03.09 | 4 themes/phases, distinct apps, two shells, all customization persisted, contrast and focus |
| A03 | R02.03, R03.02 | Named pet, all interaction states and accessories; no neglect or input theft |
| A04 | R03.01 | All 17 apps pass per-app acceptance, lifecycle, storage, responsive and locale checks |
| A05 | R03.03, R03.10 | Multi-octave piano, chord, sustain, local music and external links, consent and cleanup |
| A06 | R03.04-05 | All 13 games complete playable loops; optional rewards, no daily system |
| A07 | R03.06-08, R03.12 | Original Music Box, safe starter content, no shared memory archive, private delivery |
| A08 | R03.11, R04.02-04 | Anonymous access, zero local-private data transmission, encrypted allowlist sync, revoke/delete |
| A09 | R03.07, R04.04 | Admin draft/preview/publish/withdraw/rollback; auth and role separation |
| A10 | R04.01, R04.05, R04.12 | Vanilla-first, serverless, free limits, public source/bundle audit |
| A11 | R04.06-07 | Art provenance, adaptive quality, reduced motion, resource soak |
| A12 | R04.08 | Install, offline shell and downloaded packs, update safety, push consent/fallback |
| A13 | R04.09 | Browser/device matrix, accessibility, physical vs simulated evidence |
| A14 | R04.10-11, R04.14 | Relevant skills, research log, autonomous stages, clean checkout, honest blockers |

## End-to-end scenarios
1. Anonymous cold launch, locale, pet naming, gift, keep decoration, reload.
2. Mobile navigation, piano chord, orientation change, release held notes, home.
3. Customize all categories, reload, change shell, export, restore selected categories.
4. Create journal/note/photo/audio/file/calendar canaries; enable sync; inspect all requests and server stores; no canary transmission.
5. Admin draft/preview, anonymous denied, publish recipient-only, redeem invite, view, revoke, deny, rollback and withdraw.
6. Sync two clients, conflicting edit, corruption, resolution, delete remote; private local data unchanged.
7. Download offline packs, disconnect, use all core apps and downloaded games, reload, reconnect and update without losing data.
8. Camera deny/allow/close; tracks stopped; no transmission.
9. Long absence, clock rollback and phase changes; no pet/garden penalty.
10. Push off initially, opt-in, generic send, unsubscribe, denied permission fallback.
11. Clean checkout build and repository/dist scans, no secrets or private content; licenses present.
12. Thirty-minute churn of games/windows, no stuck audio or resource leaks.
13. Malicious inputs, imports, XSS, CSRF, brute-force and cross-role access rejected.
14. Network/backend outage: public fallback, clear errors, no fabricated live values.
