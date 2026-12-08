# Data model contract (logical; implement with schema validators)
All records versioned, bounded, stable IDs; timestamps ISO UTC unless local calendar date explicitly stored. Never use display names as keys. No arbitrary executable HTML. Validate on read, write, migration, import and decrypt. Local DB separation by object store and repository; only `syncSnapshot()` explicit fields may reach sync adapter.

| IndexedDB store | Primary key | Key fields | Sync |
|---|---|---|---|
| preferences | id | themePreset, locale, quality, volume, motion, wallpaperPreset, dock IDs, phaseOverride | allowlisted IDs/numeric values only |
| layout | shell+id | normalized bounds, pinned, order, curated decorations | yes, curated only |
| pet | id | name, trait IDs, outfit IDs, interactions, safe state | trait/outfit/progress only, never name |
| catalog | itemId | unlocked, unlockVersion, sourceEventId | yes |
| gameSaves | gameId+slot | schemaVersion, bounded domain state, score, checkpoint | validated allowlisted fields only |
| garden/room | id | plant/furniture IDs, grid positions, timestamps | catalog-only records, no custom files/text |
| privateNotes | id | text, color, position, timestamps | NEVER |
| privateJournal | id | title, body, mood, date | NEVER |
| privateCalendar | id | title, date/time, duration, zone, allDay | NEVER |
| virtualFiles | id | parentId, name, type, blobRef, metadata | NEVER |
| privateBlobs | id | bytes, mime, size, hash | NEVER |
| gallery/drawings/music | id | fileRef, local metadata, queue/layers | NEVER |
| focusSessions | id | durations, elapsed, local timestamps | NEVER |
| lettersLocal | id | read/archive flags, explicitly saved private copy | NEVER |
| publicContent | id | safe public revision, payload, fetchedAt | fetch only, not sync |
| syncLocal | id | enabled, syncId, capability, CryptoKey, revision, retryState | capability used auth only; key never transmitted |

Server SQL logical tables: `admin_users` (id, password_hash or provider subject, disabled), `sessions` (hash, role, subject, expires_at, revoked_at), `recipient_invites` (hash, expiry, consumed_at, revoked_at), `content` (id, type, visibility, current_published_revision, state), `content_revisions` (id, content_id, version, localized_payload JSON, created_at, created_by, state), `sync_vaults` (id, capability_hash, envelope JSON, revision, updated_at), `push_subscriptions` (id, scope, endpoint, p256dh, auth, created_at, revoked_at), `rate_limits` (scope/hash, counter, expiry), `creator_audit` (action, content_id, revision, timestamp). Foreign keys, uniqueness, indexes on published visibility/version and expiry; transaction publish and optimistic revision update. No recipient personal journal etc tables. No read receipt. Remove expired sessions/invites/counters by opportunistic bounded maintenance or safe supported cron. Keep retention minimal. Content revision history creator controlled; public withdrawal cannot recall copies.

Export: `{format:"for-poem-backup",version:1,createdAt,categories,records,assetManifest}` plus blobs with SHA-256 hashes in archive. Warn exports may contain sensitive plaintext; user chooses categories and stores locally. Optional encrypted export separate from sync. Import previews types, limits, checksums, rejects path traversal/zip bombs, transactionally merges or replaces selected categories, never overwrites private data as side effect of sync. Do not import executable HTML/SVG scripts; sanitize or rasterize safely.
