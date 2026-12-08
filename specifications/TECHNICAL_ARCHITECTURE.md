# Technical architecture
## Chosen baseline
HTML5/CSS/vanilla JS ES modules, Vite (dev/build), Node LTS verified at execution, npm lockfile, ESLint, Node test runner or Vitest, Playwright Chromium/Firefox/WebKit and axe for dev tests. No React or frontend framework by default. Use JSDoc types and checkJs or TypeScript checking without introducing framework runtime. If a narrowly scoped library (e.g. physics) demonstrably improves reliability, record size, license, tests and justification. Production native APIs: DOM, Pointer Events, WAAPI, SVG, Canvas2D, Web Audio, IndexedDB, Web Crypto, Service Worker. Minimal server-only DB client and established auth/session/crypto libraries if needed. Avoid bespoke security primitives. Pin versions after verifying current compatibility.

## Target repository layout (implementation)
```text
src/
  main.js
  core/{registry,events,state,storage,i18n,motion,audio,permissions,quality}/
  shells/{desktop,mobile,shared}/
  apps/{letters,gallery,piano,music,capybara,garden,notes,journal,calendar,arcade,drawing,photo-booth,focus,weather,calculator,files,settings}/
  games/{fishing,dress-up,cafe,gardening,rhythm,runner,adventure,merge,room,jigsaw,post-office,hot-springs,flower-shop}/
  systems/{pet,catalog,environment,gift,virtual-fs,sync,content}/
  styles/{tokens,base,components,themes,apps}/
  locales/{en.json,id.json}
  assets/{icons,characters,wallpapers,game-art,audio,fonts}/
  admin/
public/{manifest.webmanifest,icons,offline.html}/
api/                  # Vercel serverless entrypoints only
server/{auth,db,content,sync,push,validation}/
migrations/
tests/{unit,integration,e2e,fixtures,security,visual}/
scripts/{audit,build,verify}/
docs/{decisions,stage-evidence,release}/
```
Paths are suggestions; maintain equivalents and boundaries. Static build to dist, public web entry `/`, admin entry `/studio/` with dedicated bundle and auth. API routes `/api/...` as in contracts/API_CONTRACT.md; verify Vercel config and route precedence, avoid SPA fallback swallowing API or service worker. Serve same-origin only, HTTPS. Keep server imports and env vars out of frontend graph; inspect built output. Never put secrets in VITE_* or public environment variables. Use serverless DB, not ephemeral filesystem or memory for durable data. Candidate Neon free PostgreSQL via parameterized queries; migrations explicit and repeatable. Avoid ORM complexity unless warranted.

## Runtime boundaries
App registry lazy dynamic import, app instance scoped AbortController and disposers; event bus with validated non-sensitive events; pure game/character reducers independent of renderer; one animation scheduler and one audio service; storage repositories per domain; content adapter public vs private; isolated sync module receives explicitly shaped data, never entire DB dump. No service worker intercept of admin or private endpoints. Server uses bounded input size, pagination, parameterized queries, authenticated actions, transactional publish, CSRF protections, throttling, sanitized structured text, no arbitrary file execution. No telemetry. Network allowlist documented.

## Commands to implement
`npm ci`, `npm run dev`, `npm run build`, `npm run preview`, `npm run lint`, `npm run typecheck`, `npm run test:unit`, `npm run test:integration`, `npm run test:e2e`, `npm run test:privacy`, `npm run audit:assets`, `npm run audit:public`, `npm run verify` (runs appropriate non-destructive checks). Separate server integration test with disposable database or local adapter, no production mutation. `vercel dev` only if configured; use explicit local fixtures for offline tests. Ensure package scripts really exist and CI uses them. Do not claim dev tooling installed until verified.

## Data reliability
IndexedDB versioned transactions with migrations, stable IDs and validation, quota error handling, cross-tab coordination with BroadcastChannel fallback, write debouncing and atomic save before reporting success. App launch remains possible when persistence blocked. Use `navigator.storage.persist()` only after explanation; no guarantee. Export portable versioned JSON plus bounded binary archive with manifest hashes; validate sizes and integrity before import, preview categories, merge/replace confirmation, rollback on failure. No auto-upload. Model transient state separately, do not serialize DOM, timers or audio nodes. See contracts/DATA_MODEL.md.

## No paid plan
Vercel Hobby personal noncommercial only, free DB candidate with cap, bounded storage/read limits; no external paid font, assets, API, AI runtime or analytics. Free-tier quotas checked at deployment, avoid paid trials and auto-upgrade. Public build works with safe packaged content if API down. Admin/sync/push status honest, retry later, no fake success. Service availability cannot be guaranteed. No provisioned service from this document.
