# API contract / proposed version 1
Same-origin HTTPS JSON, response errors `{code,messageKey,requestId?}` with no private text or stack. Request validation and authorization always server-side. For mutations require allowed Origin, CSRF token for cookie sessions, Content-Type application/json and bounded body. Use 400 invalid, 401 missing auth, 403 denied, 404 not visible, 409 revision conflict, 413 size, 429 rate limit, 503 unavailable. Never expose existence of private resources to public. Server chooses max sizes (e.g. title 120 chars, body 12k chars, content request 64 KiB, ciphertext 512 KiB, page 30) and tests. Verify provider limits. All private/auth responses no-store. Public GET ETag and short CDN TTL only for public-safe data. Never cache auth-dependent response.

| Method / route | Authorization | Purpose |
|---|---|---|
| GET /api/content/public | anonymous | published public index/items, bounded pagination and revision |
| POST /api/recipient/redeem | invite capability in body | consume one-time invite, scoped session |
| GET /api/content/recipient | recipient cookie | current authorized published private items |
| POST /api/recipient/logout | recipient + CSRF | revoke session |
| POST /api/studio/login | strong credentials | rate-limited admin session |
| POST /api/studio/logout | admin + CSRF | revoke session |
| GET /api/studio/session | admin cookie | current role and CSRF token |
| GET /api/studio/content | admin | drafts/published/withdrawn own content |
| POST /api/studio/content | admin + CSRF | create draft |
| PATCH /api/studio/content/:id | admin + CSRF + If-Match | save draft revision |
| GET /api/studio/content/:id/revisions | admin | revision history/preview |
| POST /api/studio/content/:id/publish | admin + CSRF + If-Match | atomic publish explicit visibility |
| POST /api/studio/content/:id/withdraw | admin + CSRF + If-Match | withdraw |
| POST /api/studio/content/:id/rollback | admin + CSRF + If-Match | new revision from selected prior snapshot |
| POST /api/studio/invites | admin + CSRF | generate invite, return once |
| POST /api/studio/invites/revoke | admin + CSRF | revoke invitation and/or sessions |
| POST /api/sync/vault | random client capability, rate-limited | create opaque vault; hash capability server-side |
| GET /api/sync/vault/:id | bearer capability | opaque envelope and revision |
| PUT /api/sync/vault/:id | bearer capability + If-Match | atomic ciphertext revision update |
| DELETE /api/sync/vault/:id | bearer capability | erase remote encrypted blob |
| POST /api/push/subscribe | explicit opt-in, scoped auth as applicable | validated subscription, opaque deletion capability for public |
| POST /api/push/unsubscribe | ownership proof | remove endpoint |
| POST /api/studio/push/send | admin + CSRF | bounded generic publish notification, no private body |

Content shape `{id,type,visibility,revision,locales:{en:{title,blocks},id:{title,blocks}},publishedAt}`. Blocks limited to text, paragraph, curated illustration ID, curated melody ID, safe HTTPS external link with label. No arbitrary HTML, no user-provided script/SVG or remote asset embed. Preview draft uses same validated renderer under admin authorization. Public endpoint only selects published public rows, never draft metadata.

Sync envelope `{schemaVersion:1,algorithm:"AES-GCM",iv,ciphertext,revision}` base64url encoding, strict length, random IV, AAD canonical UTF-8 including vault id/version/revision. Capability and key independent. Server never sees plaintext or data key; test `If-Match` concurrency, deletion and malformed envelope. Creation rate limited, caps per vault/global with free-tier safe failure. Prevent open relay push: validate HTTPS push endpoints, use provider/library safety guidance and SSRF defenses, prohibit private/loopback/link-local targets and redirects; if endpoint verification is not safe, disable send and record blocker. Never store push subscription in public response. No network access to private local data stores. Verify route syntax matches actual Vercel deployment and local adapter.
