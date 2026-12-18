# For Poem services

The desktop and bundled letters work without a database. PostgreSQL stores Studio revisions, recipient invitations and encrypted sync data. Web Push is optional.

## Studio and hosting

An unpublished draft stays separate from the revision a recipient sees. If a save fails, export the draft before closing the tab. Importing a valid export creates a new draft.

Keep preview and production credentials separate. Use a schema owner for migrations and a restricted role for the running service. The application needs access to its tables and audit sequence. Verify the database TLS certificate.

- Keep `DATABASE_URL`, `ADMIN_PASSWORD_HASH` and `RATE_LIMIT_KEY` in protected server settings. Never expose them through a VITE_ variable. The creator keeps the original password.
- Set `APP_ORIGIN` to the full HTTPS origin without a trailing slash. Keep the Studio and API routes intact. Check secure cookies, private response caching, anonymous fallback and single-use invitations before publishing personal material.
- Push uses a separate VAPID key pair and a contact address. Keep the private key on the server. Readers can refresh Letters manually if their browser cannot receive notifications.

## Boundaries and maintenance

- The creator can publish safe public material or text for an authorized recipient. Private letters are visible to the creator and hosting/database operators. There are no read receipts. Access revocation clears issued recipient sessions and their notification subscriptions. Public copies may outlive withdrawal.
- Sync uses a random client encryption key with AES-256-GCM and an independent random server capability. The recovery code is shown on initial setup. Save it separately to pair another device. There is no account recovery. Deleting remote sync erases the active vault and revokes its capability while preserving local saves. Database provider retention can preserve earlier copies of ciphertext. Compromised scripts on the origin can access local data while running.
- Creator sessions last up to four hours and recipient sessions last up to 30 days. Invites expire after 48 hours and are redeemed once. A replacement invite invalidates the previous unused invite. Revoke access also ends active recipient sessions. To replace a creator credential, generate a fresh verifier, update the environment, and rotate out the previous deployment. The new verifier invalidates existing creator sessions.
- Studio caps content at 80 items, 120 revisions per item and 3,000 revisions overall. Audit metadata is capped at 500 actions with a 180-day retention target and opportunistic cleanup. Public and recipient responses return up to 10 items at a time. The database stores no read history.
- Sync caps storage at 32 vaults and 256 KiB of ciphertext per vault. Each vault permits up to 10,000 writes. When it reaches the cap, device saves and recovery of the current blob remain available. Delete unused vaults to release space. Rate-limit counters are short lived and pseudonymized using a server key.
- Push accepts recognized Google, Mozilla, and Apple endpoints, caps subscriptions at 20 per scope, and deletes expired/invalid subscriptions. Subscription registrations expire within 90 days and recipient subscriptions end with the matching recipient session. The send scope comes from the current published revision. Push contains a generic alert and the app root only. Each revision permits one send attempt. An attempted send is not a delivery guarantee.
- Quota or service outages leave the public bundled content and local apps working. Creator and cloud actions surface an availability error. [Vercel Hobby](https://vercel.com/docs/plans/hobby), [Vercel function limits](https://vercel.com/docs/functions/limitations), [Neon Free plan](https://neon.com/blog/how-to-make-the-most-of-neons-free-plan)
- The server pins MIT-licensed `pg` for parameterized PostgreSQL transactions and MPL-2.0-licensed `web-push` for interoperable VAPID and encrypted Web Push. They are excluded from the public frontend graph. Rotate keys and review provider limits during maintenance.
