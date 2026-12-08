# Autonomous implementation stages
No routine approval gates. Work through every stage, test real behavior, fix regressions and continue unrelated work if a service or physical device is unavailable. Maintain docs/stage-evidence/ledger.md with requirement IDs, commands, environment, screenshots, PASS/FAIL/BLOCKED/NOT RUN, decisions and remaining issues. Commit locally in reviewable increments if safe. Never overwrite existing user work.

| Stage | Deliverable | Gate |
|---|---|---|
| 00 | Repo/tool/skill inventory, research, license log, test harness, threat model | reproducible starter, no secrets, verified tooling |
| 01 | OS kernel, storage, registry, i18n, window manager, mobile navigation | 8 windows, resize, reload, touch/back, migration, locale parity |
| 02 | Signature vertical slice: boot, mascot, 4 themes and phases, motion, audio, Music Box | full gift loop in both shells, reduced motion, original art |
| 03 | Pet engine, garden, wardrobe, room, catalog, all personalization | all pet states, save/reload, no absence penalty |
| 04 | Letters, Gallery, Notes, Journal, Calendar, Files, Settings, Calculator | real operations, privacy, errors, migration and backup |
| 05 | Piano, Music, Drawing, Photo Booth, Focus, Weather | audio, permissions, export, time correction, offline errors |
| 06 | All 13 arcade games, integrated rewards | complete loops, content minima, persistence and control tests |
| 07 | Serverless admin, recipient invite, publishing, rollback, encrypted sync | auth, CSRF/XSS, canary privacy tests, revision conflicts, revocation |
| 08 | Installable PWA, offline packs, update flow, optional push | offline and upgrades, private cache exclusion, consent/unsubscribe |
| 09 | Remaster, cross-device QA, performance and accessibility | budgets, screenshots, soak, regression and matrix evidence |
| 10 | Public-safe repository, Vercel configuration, maintenance guide | clean build and source audit, free-tier verification, authorized deploy smoke |

Each stage: read relevant specs, implement vertical slices rather than placeholders, run lint/typecheck and focused tests, inspect actual rendered UI, update ledger and rerun affected earlier tests. No stage passes if required tests fail. Do not declare release complete at scaffold or mockup. External account setup, public push and production deployment require actual permissions, not merely autonomous development instruction. If context limits interrupt execution, record reproducible handoff with exact next steps.
