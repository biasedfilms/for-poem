# Confirmed requirement register
Use these IDs in the implementation ledger and tests. All interview choices are represented. D decisions resolve ambiguity; C proposals are adopted by delegated creative authority, not direct user choices.

| ID | Requirement | Primary specification |
|---|---|---|
| R01.01 | Mutual romantic interest; affectionate, moderate, nonchalant tone | ROMANTIC_EXPERIENCE |
| R01.02 | Gift, recurring usefulness, indirect affection, technical impressiveness and personal space | PRODUCT_REQUIREMENTS |
| R01.03 | Romantic intensity 3/5; warmth, humor, playful detail, never cheesy | CONTENT_GUIDELINES |
| R01.04 | Recipient enjoys piano, capybaras, pink and pastel colors; quiet and warm, playful with familiarity | ART_DIRECTION |
| R01.05 | First impression: impressed; personal computer and creator's gift combined | DESKTOP_OS |
| R01.06 | Name For Poem; full English and Bahasa Indonesia | DESIGN_SYSTEM |
| R01.07 | Discreet credit, occasional messages, dedicated gift, secrets; revisit via apps, entertainment, personalization and new content | ROMANTIC_EXPERIENCE |
| R01.08 | Relaxing, natural copy; no generic AI-generated appearance; no em dashes | CONTENT_GUIDELINES |
| R02.01 | Original retro-modern OS; balanced editorial, cozy, cute, Japanese-minimal and analog influences | ART_DIRECTION |
| R02.02 | Multiple themes and selectable wallpapers, pink varies by theme | DESIGN_SYSTEM |
| R02.03 | Capybara is mascot, desktop companion, dedicated pet and Easter egg; adorable original 2D cartoon | CAPYBARA_ENGINE |
| R02.04 | Real OS-like boot, cute animated personalized welcome including For Poem | DESKTOP_OS |
| R02.05 | Highly immersive interactive motion; distinct app treatments with shared system chrome | ANIMATION_SYSTEM |
| R02.06 | Four living day phases: morning, afternoon, evening, midnight | DESKTOP_OS |
| R02.07 | Subtle OS sounds; consent and volume controls | AUDIO_SYSTEM |
| R02.08 | Desktop shell and bespoke mobile OS; high consistency and interactivity | MOBILE_OS |
| R02.09 | Extensive persistent personalization and full natural EN/ID switcher | DESIGN_SYSTEM |
| R02.10 | External references, original execution, cute and fun rather than stiff | research/ASSET_LICENSING.md |
| R03.01 | All 17 listed applications, including Gallery, fully functional | APPLICATIONS |
| R03.02 | Poem names capybara during setup; full pet personality, customization, progression, all listed interactions | CAPYBARA_ENGINE |
| R03.03 | Realistic piano, multiple octaves, sustain | AUDIO_SYSTEM |
| R03.04 | Fishing, dress-up, café, garden, rhythm, runner, adventure, merge, room decorating, jigsaw; original bonus concepts | ARCADE_GAMES |
| R03.05 | Optional pressure-free progression; no daily system | PROGRESSION |
| R03.06 | Future personal content reserved; romance-first original safe starter content | CONTENT_GUIDELINES |
| R03.07 | Publish new letters/surprises after deployment | ADMIN_STUDIO |
| R03.08 | No shared memories feature for now; Gallery supports local imports, safe illustrations | APPLICATIONS |
| R03.09 | All personalization choices: icons, decorations, palettes, cursors, dock, widgets, room, accessories, startup, sound packs | DESIGN_SYSTEM |
| R03.10 | Local music playback and external playlist links | AUDIO_SYSTEM |
| R03.11 | Her own space, no joint gameplay or shared personal features | DATA_AND_PRIVACY |
| R03.12 | Invent original cute romantic surprise; large complete release | ROMANTIC_EXPERIENCE |
| R04.01 | Best architecture prioritizing vanilla; lightweight serverless | TECHNICAL_ARCHITECTURE |
| R04.02 | Publicly accessible site | DATA_AND_PRIVACY |
| R04.03 | Local-first, optional encrypted cloud sync; journal, notes, personal photos device-only | DATA_AND_PRIVACY |
| R04.04 | Full private admin studio: draft, preview, publish | ADMIN_STUDIO |
| R04.05 | Vercel deployment; completely free within free-tier caps | development/RELEASE_CHECKLIST |
| R04.06 | Original artwork using best combination and properly licensed assets | ART_DIRECTION |
| R04.07 | Maximum visual quality, automatic adaptation | ANIMATION_SYSTEM |
| R04.08 | Installable PWA, offline functionality, optional notifications | PWA_AND_NOTIFICATIONS |
| R04.09 | Modern device/browser compatibility with graceful fallbacks | development/TESTING_MATRIX |
| R04.10 | Relevant repository skills, missing custom skills, external research | research/ASSET_LICENSING.md |
| R04.11 | Autonomous end-to-end development | development/ACCEPTANCE_CRITERIA.md |
| R04.12 | Public GitHub only reusable engine and safe demo content | development/RELEASE_CHECKLIST.md |
| R04.13 | Maximum-detail build kit; all credits: boot, About, signed romantic surprise | ROMANTIC_EXPERIENCE |
| R04.14 | Unspecified details delegated to appropriate judgment; no further routine questions | repository maintainer instructions |

## Resolution and adopted creative decisions
- D01: Public site contains safe public content. True private messages use explicitly recipient-restricted server delivery; public content is public even with no index or secret URL. No private media in repository or public cache. Recipient access is optional and separate from public launch.
- D02: Sync only non-sensitive settings, catalog unlocks, pet and game state. Never sync diary, notes, photos, personal drawings, calendar events, imported files/audio, exact location, private letters or their read state. Manual device backup is recipient-controlled. Distinguish encryption from local-only.
- D03: Vercel static build plus minimal Node functions and Neon free-tier candidate; verify availability before provisioning. Static public mode works without external service. Release cannot claim admin/sync live until verified.
- D04: Public sample content must be safe for all audiences. Personal content later through admin studio, not git. No fake memories. No tracking Poem, no read receipts, no account analytics.
- C01: Music Box is the signature surprise. C02: Post Office, Hot Springs, Flower Shop are three bonus games. C03: Shared catalog unlocks cosmetic rewards, no pressure. C04: Optional recipient invite mechanism for private delivery, no shared user features. C05: Native frontend with small tooling and selective dependencies, not an OS emulator.
