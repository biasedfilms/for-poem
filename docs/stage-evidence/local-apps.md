# Local applications evidence

## Scope and environment

This record covers Letters, Gallery, Notes, Journal, Calendar, Files and Calculator from stage 04, and Piano, Music, Drawing, Photo Booth, Focus and Weather from stage 05. Settings and shared shell behavior have separate evidence. Verification ran on macOS 27.2.1 arm64 with Node 26.14.0 and Playwright 1.65.2. A local installed Chrome 158 was used to inspect the Gallery at 1280 × 800 and the Piano at 320 × 568 CSS pixels. Firefox and WebKit refer to the Playwright engines.

## Commands

- `node --test tests/local-apps.test.js` exercises the arithmetic grammar, leap-day grid, file ancestry and names, focus deadline reconciliation and bounded ID3 title/artist parsing.
- `npm run build` builds the public desktop and Studio.
- `npx playwright test tests/e2e/local-apps.spec.js --workers=3` drives the production preview. The suite blocks service workers so Playwright can intercept the publication and weather fixtures. Separate desktop tests cover service-worker installation and offline reload.
- The anonymous provider check used `curl` with Open-Meteo's forecast endpoint and the same coarse Jakarta coordinates as the app. The live response contained current temperature, condition code and five daily rows in Celsius. The Playwright UI test uses a distinct intercepted forecast fixture. [Open-Meteo free noncommercial terms](https://open-meteo.com/en/terms)

## Results

The build and package-scoped lint passed. Unit testing passed 5 cases. The Playwright release suite passed 7 cases and skipped its full Chromium-specific app smoke in Firefox and WebKit.

| App | Status and evidence | Additional acceptance coverage pending |
|---|---|---|
| Letters | PASS for local unfold, read and archive. Chromium, Firefox and WebKit verified a public refresh, a malformed replacement that preserves a safe copy, withdrawal and an explicit private fetch and save. | The browser routes used fixtures. Hosted recipient authorization and cache behavior need the stage 07 deployment checks. |
| Gallery | PASS for local image import, description, fullscreen viewer and rendered PNG export in Chromium. Desktop starter illustrations visually inspected. | Batch import, invalid-image rejection, album mutation and reload now pass the expanded three-engine suite. Physical swipe, large-file stress and quota exhaustion for images remain untested. |
| Notes | PASS for literal HTML-like text, reopen, deletion and undo in Chromium. The open draft survived an immediate language change in all three engines. | The expanded suite passes quota failure, retry and reload in all three engines. Physical-device offline behavior remains untested. |
| Journal | PASS for create, save and text export in Chromium. The request canary found no journal body in observed network requests. | Confirmed deletion and reload now pass the expanded suite. A journal-specific quota failure and live hosted-sync session remain untested. |
| Calendar | PASS for creating and reopening a leap-day event in Chromium. The unit test covers the visible grid over the month boundary. | Year boundaries and skipped daylight-saving time now pass the expanded suite. Physical controls and the in-app reminder clock remain untested. |
| Files | PASS for folder creation, import, copy, trash and restore in Chromium. Unit tests cover cyclic ancestry and traversal-like names. | Subtree moves, cycles, sibling collisions and a two-tab duplicate-name race now pass all three engines. Files-specific quota exhaustion remains untested. |
| Calculator | PASS for nested precedence, percent and Enter in Chromium. Unit tests cover decimal precision, unary signs, malformed input and division by zero. | The Indonesian decimal separator and long numeric input were not exercised through a browser. |
| Piano | PASS for key-down/up, chord, octave switch, sustain toggle and 16 simultaneous active keys in Chromium. The 320px view fit without clipping and was visually inspected. | Physical multitouch, sustained audio envelopes, measured A4 frequency and latency, audio routing and narrow-device performance still need hardware checks. |
| Music | PASS for local WAV playback, pause and persisted queue order in Chromium. The bounded ID3v2 text parser has a v2.4 fixture and a truncated-tag fixture. | Only ID3 title and artist frames are read automatically. Other formats use the file name and editable details. Codec failure and offline replay now pass in Chromium. Background playback and output routing still need broader browser and physical-device coverage. |
| Drawing | PASS for pointer strokes, undo, redo, save, PNG download and draft restoration in Chromium. | Pen pressure, high-DPR resize during a stroke, exact PNG dimensions and local storage failures still need additional checks. |
| Photo Booth | PASS in Chromium for explicit permissions with a simulated no-audio stream, capture, track termination, local image fallback and strip download. | Physical camera permission, revocation and switching were not run. Browser availability and permission may vary by device. |
| Focus | PASS for a changed duration, pause and break mode in Chromium. Unit coverage includes forward deadline and backward-clock bounds. | Reload and sleep reconciliation, end chime and storage history were not exercised in the browser smoke. |
| Weather | PASS for explicit consent, manual city selection, temperature units and refresh cache in Chromium with an intercepted response. A separate live check confirmed the provider's response shape. | Preset city selection deliberately requests no geolocation permission. The browser suite did not simulate a failed provider or stale cache. |

Local app implementation and the smoke checks above have evidence. The full stage 04 and 05 release gates remain open for the named acceptance checks and for physical Safari, iPhone, Android, Windows and assistive-device verification.

## Expanded regression results on 2026-12-07

The complete 85-pass browser run added Gallery batch import, malformed image rejection, album rename/delete and reload; Journal confirmed deletion/reload; Calendar year boundaries and a skipped daylight-saving time; Files subtree moves, cycle rejection, case-insensitive sibling collisions and a two-tab collision; Music codec failure and saved offline replay in Chromium; note quota recovery and database upgrade preservation in all three engines. The Files race and WebKit native Blob storage failure were reproduced and corrected before this run. On-device media uses an internal byte representation and is reconstructed as Blob objects for existing app APIs. The remaining physical-device and broader failure-path checks above retain their separate status.
