# Publishing, sync and device backup evidence

Verified on 2026-12-07 WITA with macOS 27.2.1 arm64, Node 26.14.0, PostgreSQL 18.7 and Playwright 1.65.2 using headless Chromium 159.0.8154.6.

## Publishing and server privacy

**PASS, local disposable database and browser.** `FOR_POEM_TEST_POSTGRES=1 FOR_POEM_TEST_BROWSER=chromium node --test tests/service*.test.js tests/backup.test.js` completed 19 tests with zero failures or skips. The suite created a temporary PostgreSQL cluster and used a local HTTP listener. It checked creator cookie attributes and logout behavior, durable credential throttling, Origin and CSRF protections, immutable publication and rollback, anonymous public revalidation, invite single use and recipient revocation. The Chromium run covered Studio sign-in, save, narrow reader preview, literal text rendering, locale fallback, publication and Indonesian UI. Chromium axe reported zero violations on the authenticated Studio screen tested.

## Encrypted sync and device backup

**PASS, local functional and regression checks.** The same suite verified that independently paired clients send only allowlisted ciphertext, keep private fixture data out of the decoded sync snapshot and requests, reject revisions and malformed envelopes, preserve local data on corruption, pause without fetching, and delete the vault. The sync regression changes a device preference between snapshot collection and commit preparation and checks that the newer value survives. The runner checkpoint test preserves completed distance segments.

The backup tests round-tripped records from every supported category, checked that selected restoration excludes other stores, and rejected altered assets, malformed album and calendar records, and cyclic file hierarchies. Backup size is measured in UTF-8 bytes, including serialized structure, so exported files fit the import size limit. Domain validation runs before restoration can delete or write records.

## Offline and push boundaries

**PASS, source review of boundaries and local API fixture.** The service worker bypasses Studio and private API routes, caches only anonymous public publication responses with a public cache directive, and lets a live response through when the public-cache write fails. Settings starts the browser subscription inside the explicit click handler. Private subscription registration remains scoped to a valid recipient session, and the browser registration is rolled back when server enrollment fails. The server test used generated disposable VAPID keys and an injected sender to verify scope and invalid subscription cleanup. [Apple Web Push guidance](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers)

**NOT RUN, real push and device installation.** A live APNs, Google, or Mozilla delivery and physical iOS or Android installation were outside the verified local fixture.

## Build checks and hosted setup

**PASS.** `npm run lint` and `npm run typecheck` exited successfully. `npm test` passed 40 tests after the Arcade agent completed the runner boundary fix.

**BLOCKED, hosted service verification.** No Vercel or Neon environment was configured for this run. Hosted rewrites, HTTPS cookies, quota behavior and delivery need an authorized preview on the intended infrastructure. Reproducible setup and provider limits are in [the service guide](../../server/README.md).
