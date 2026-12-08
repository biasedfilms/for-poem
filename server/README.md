# For Poem services

The public experience works without a database. PostgreSQL enables the creator studio at `/studio/`, recipient invitations in Letters, and optional encrypted settings sync. Web Push is a separate opt-in.

## Local verification

Run `npm ci` and `FOR_POEM_TEST_POSTGRES=1 node --test tests/service-integration.test.js` with `initdb` and `pg_ctl` on PATH. The integration suite creates a new PostgreSQL cluster in its own temporary directory, listens on a private Unix socket, and deletes the cluster after the run. It does not use `DATABASE_URL`. The push test uses an injected delivery fixture and does not contact a provider.

To run the same suite with a browser, set `FOR_POEM_TEST_BROWSER=chromium`, `firefox`, or `webkit` after installing that Playwright browser. The browser run uses temporary credentials and content. The Chromium run includes the automated axe check.

For manual Studio work, use an empty disposable PostgreSQL database. Generate a new credential and store the output outside the repository with owner-only permissions.

```sh
umask 077
node server/setup.js creator > /tmp/for-poem-creator.env
```

Save the generated `STUDIO_PASSWORD` in a password manager. Keep that raw password out of hosting settings and environment files used by the app. Copy only the verifier and rate-limit key into a protected server environment file. Add a `DATABASE_URL` for the disposable database and `APP_ORIGIN=http://127.0.0.1:4174`. Then run both commands from the repository root.

```sh
node --env-file=/path/to/for-poem-server.env server/migrate.js
node --env-file=/path/to/for-poem-server.env server/local.js
```

Open `http://127.0.0.1:4174/studio/`. Preview uses the same structured renderer as Letters. An unpublished edit stays outside the reader's published revision. If a save fails, copy the draft via Export before closing the tab. A valid export imports as a new draft. Revision history in an export remains available for manual reference.

## Optional hosted setup

1. Choose a dedicated Neon Free PostgreSQL project and Vercel Hobby personal project. Use the server-only names below. Keep preview and production credentials separate and use only disposable content in previews.
2. Run the migration once with a role that has schema ownership. Use a least-privilege runtime role with access to the service tables and audit sequence. For a pooled database URL, use TLS certificate verification as required by Neon.
3. Set `APP_ORIGIN` to the exact HTTPS origin, with no trailing slash. Set `DATABASE_URL`, `ADMIN_PASSWORD_HASH`, and `RATE_LIMIT_KEY` in the provider's protected environment, with no `VITE_` prefix. The raw creator password stays with the creator.
4. Build the static site with `npm run build`. Preserve `/studio/` and the `/api/` bridge routing in Vercel. Verify secure cookies, `Cache-Control: no-store` on private paths, anonymous public fallback, and one-time redemption on the real hostname before using personal content.
5. For optional push, generate a separate pair with `node server/setup.js push`. Set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT`, using a maintained HTTPS contact URL or `mailto:` address as the subject. Validate public and recipient delivery in the intended browsers before enabling it. Unsupported push providers can still use manual refresh in Letters.

## Boundaries and maintenance

- The creator can publish safe public material or text for an authorized recipient. Private letters are visible to the creator and hosting/database operators. There are no read receipts. Access revocation clears issued recipient sessions and their notification subscriptions. Public copies may outlive withdrawal.
- Sync uses a random client encryption key with AES-256-GCM and an independent random server capability. The recovery code is shown on initial setup. Save it separately to pair another device. There is no account recovery. Deleting remote sync erases the active vault and revokes its capability while preserving local saves. Database provider retention can preserve earlier copies of ciphertext. Compromised scripts on the origin can access local data while running.
- Creator sessions last up to four hours and recipient sessions last up to 30 days. Invites expire after 48 hours and are redeemed once. A replacement invite invalidates the previous unused invite. Revoke access also ends active recipient sessions. To replace a creator credential, generate a fresh verifier, update the environment, and rotate out the previous deployment. The new verifier invalidates existing creator sessions.
- Studio caps content at 80 items, 120 revisions per item and 3,000 revisions overall. Audit metadata is capped at 500 actions with a 180-day retention target and opportunistic cleanup. Public and recipient responses return up to 10 items at a time. The database stores no read history.
- Sync caps storage at 32 vaults and 256 KiB of ciphertext per vault. Each vault permits up to 10,000 writes. When it reaches the cap, device saves and recovery of the current blob remain available. Delete unused vaults to release space. Rate-limit counters are short lived and pseudonymized using a server key.
- Push accepts recognized Google, Mozilla, and Apple endpoints, caps subscriptions at 20 per scope, and deletes expired/invalid subscriptions. Subscription registrations expire within 90 days and recipient subscriptions end with the matching recipient session. The send scope comes from the current published revision. Push contains a generic alert and the app root only. Each revision permits one send attempt. An attempted send is not a delivery guarantee.
- Vercel Hobby documents 1 million function invocations and 4 active CPU hours for included usage. Its standard function payload limit is 4.5 MB. Neon announced 100 projects at 100 compute-unit-hours per project per month and 1 GB per project, with an aggregate 20 GB storage cap. These limits were checked on December 6, 2026. Keep both providers on their free plans. Quota or service outages leave the public bundled content and local apps working. Creator and cloud actions surface an availability error. [Vercel Hobby](https://vercel.com/docs/plans/hobby), [Vercel function limits](https://vercel.com/docs/functions/limitations), [Neon Free plan](https://neon.com/blog/how-to-make-the-most-of-neons-free-plan)
- The server pins MIT-licensed `pg` for parameterized PostgreSQL transactions and MPL-2.0-licensed `web-push` for interoperable VAPID and encrypted Web Push. They are excluded from the public frontend graph. Rotate keys and review provider limits during maintenance.
