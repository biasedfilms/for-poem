# Deployment and maintenance

## Local checks

Run `npm ci --ignore-scripts`, `npm run verify`, and `npm run test:e2e`. Install the three Playwright browsers if missing. Run `FOR_POEM_TEST_POSTGRES=1 FOR_POEM_TEST_BROWSER=chromium npm run test:integration` against a disposable local PostgreSQL installation. This creates and removes its own temporary cluster. The database connection from a live deployment is never used by this command.

Build output is `dist`. The root page and `/studio/` are separate Vite entries. The browser has no third-party runtime dependencies. The server uses pinned PostgreSQL and Web Push packages. Type checking currently covers the core settings and geometry model. ESLint checks the authored JavaScript across client, server, scripts and tests.

## Authorized hosting

Use a personal noncommercial Vercel Hobby project and a dedicated Neon Free database. Provider quotas were checked on 2026-12-06, with sources and current bounds recorded in `server/README.md`. Verify the account still offers these free entitlements before creating a resource. Keep trial upgrades and payment products disabled. Local anonymous apps work through a provider outage. Cloud operations report an error when the backend is unavailable.

Set Vercel's Node runtime to a supported version compatible with the package engine range. Node 24 was the documented deployment target at the research date. `vercel.json` supplies build, output, API bridge rewrite and security headers. Actual CDN routing, TLS, secure cookies, function packaging and free account quotas require verification against an authorized preview URL.

Use the server setup script to generate the creator verifier and rate-limit secret into an owner-only local file. Follow `server/README.md` for exact migration and secret names. Put only the verifier and server secrets in the provider environment. Keep the raw creator password in the creator's password manager. Preview and production use separate database credentials and safe demo content. No secret uses a `VITE_` variable.

Run migration with a schema-owning credential, then use a runtime database role with only required table and sequence access. Keep TLS verification enabled. The server's anonymous path serves public revisions only. Private content, sessions, sync and push responses use `no-store`. The worker bypasses Studio and private API paths.

Before private content is used, verify anonymous denial, one-time invite redemption, access revocation, CSRF, rollback, withdrawal, encrypted sync conflict handling and remote deletion on the actual hostname. Verify push separately with a consenting device and generic messages. There is no production URL in the local records.

## Updates and recovery

The worker precaches a content-hashed shell and offers a separate Arcade download. The previous shell cache is retained during upgrade. Settings exposes a waiting update only after other app windows close. IndexedDB is independent of cache removal. First-time offline visits still require an initial successful load.

Before a release, export creator drafts and verify restoring a safe sample backup on a separate browser profile. Keep recipient backups under recipient control. Record the deployed Git commit, apply migrations explicitly, verify the anonymous fallback and then test the release on the requested browsers. If a release breaks core behavior, restore the previous deployment and preserve the database until the migration's compatibility is understood.

Review quota usage in the provider dashboard. There are no analytics or activity tracking in the product. Rotate creator verifiers and secrets if exposed. Revoke unused invitations and subscriptions. Patch dependencies with a lockfile update, rerun the relevant local checks and repeat the hosted smoke after authorized deployment.

## Known verification limits

Playwright WebKit is an automated engine on the local Mac. Physical Safari, iPhone, Android, Windows, assistive-device speech, actual camera behavior, hardware audio latency and live push delivery have separate matrix entries. Passing synthetic tests does not complete those entries. See the ledger for current status and unresolved required work.

The build generates third-party notices from installed package license files and recorded declarations. Keep the generated notice file with distribution output. Original legal text is preserved verbatim, including upstream whitespace.
