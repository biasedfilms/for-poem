# Threat model

| Boundary | Exposure | Control |
|---|---|---|
| Anonymous HTML and static cache | Publication of private material | Bundle only original demo content and exclude admin and API routes from cache. |
| IndexedDB | Shared-device access, eviction or malicious imports | Keep sensitive records local, provide explicit backups, bound records and treat all imported text as plain text. |
| Private recipient delivery | Link theft, caching or reuse | Short-lived single-use invites, separate server sessions, no-store responses and revocation. |
| Creator publishing | Unauthorized edits, CSRF, concurrent revisions | Role checks, same-origin mutations, secure cookies, throttling and revision checks. |
| Settings sync | Accidental content exposure or corruption | Explicit allowlist, client encryption, revision checks and authenticated vault access. |
| Camera, audio and push | Unexpected permissions or lingering resources | Explicit gestures, device-only capture, disposal hooks and opt-in settings. |
| Provider usage | Free-tier exhaustion | Cap records and payloads and retain an anonymous static fallback. |
