# For Poem

A small desktop made by Mikael Kalesaran, with a capybara, a piano and a music box. It opens freely in a browser and keeps personal notes, journal entries, calendar events and imported media on the device.

![For Poem desktop](docs/stage-evidence/screenshots/desktop.png)

## FP/OS Classic Edition: refinement pass

The desktop retains the classic pastel OS layout, original capybara and cinematic first launch. This pass refines interaction timing, window lifecycle, keyboard navigation, taskbar state, audio resilience, and touch layouts. See the [refinement report](docs/stage-evidence/refinement.md) for scope, regression checks and limitations. Historical screenshots in this README show earlier versions. A full Vite build and browser regression run are still required before deployment.

## Run locally

Use Node 24 or 26 and npm.

```sh
npm ci --ignore-scripts
npm run dev
```

Open the local address printed by Vite. The public experience uses bundled original starter content. The creator studio, private deliveries, cloud sync and push require the separately configured local or hosted backend.

### VS Code Live Server

Open this repository folder in VS Code, then build the preview:

```sh
npm run build
```

Click **Go Live**. If Live Server was already running, stop it and start it again so it reads the workspace setting. The included `.vscode/settings.json` serves `dist` at the server's root. Open the root address shown by Live Server, usually `http://127.0.0.1:5500/`.

Rebuild after source changes, or leave this command running for automatic rebuilds:

```sh
npm run build -- --watch
```

Build before starting Live Server: an absent `dist` folder makes the extension fall back to serving source files. Source files import CSS as modules and expect Vite to prepare those imports and serve `public` assets. For development with immediate source updates, use `npm run dev`. [Live Server verification](docs/stage-evidence/live-server.md) records the reproduced failure and tested preview flow.

```sh
npm run verify
npx playwright install chromium firefox webkit
npm run test:e2e
npm run build
npm run preview
```

PostgreSQL integration tests use a new disposable database cluster, with `initdb` and `pg_ctl` available on PATH.

```sh
FOR_POEM_TEST_POSTGRES=1 FOR_POEM_TEST_BROWSER=chromium npm run test:integration
```

## In the desktop

The 17 apps include Letters, Gallery, Piano, Music, Capybara, Garden, Notes, Journal, Calendar, Arcade, Drawing, Photo Booth, Focus, Weather, Calculator, Files and Settings. Music Box is an additional gift experience. The Arcade contains 13 games and shares wardrobe, garden and room state with the companion.

Choose English or Bahasa Indonesia from the system bar. Settings offers four themes, illustrated wallpapers, day phases, motion, sound, decoration arrangement, app order and dock customization. A separate phone home and full-screen app view share the same local data.

Audio begins after an explicit action. Camera access and notifications require an explicit opt-in. Weather uses a manual city selection and requests data only after consent. Public letters are safe starter content. Personal letters can be published through authorized recipient delivery after server setup.

## Data and recovery

Settings can export selected categories as a local backup, including imported media with integrity checks. The file may contain private plaintext. Choose its location yourself. Import previews categories and offers merge or replacement. Browser storage can be cleared or evicted, so keep a backup of anything important.

Optional sync sends an encrypted allowlist of supported settings, curated progress and catalog IDs. The recovery code is needed to pair another device. The journal, notes, pet name, personal calendar, imports and private letter state stay local. The server runbook describes encryption and account limitations.

## Release records

The [release ledger](docs/stage-evidence/ledger.md) records passing checks and open gates. The final clean-source run passed 40 unit tests and 85 browser cases, with 14 documented skips. Physical-device and hosted checks require their target environments. Production release approval depends on the full acceptance matrix.

- [Server setup, publishing, quotas and maintenance](server/README.md)
- [Deployment and maintenance](docs/release/operations.md)
- [Application evidence](docs/stage-evidence/local-apps.md)
- [Reference review](docs/release/research.md)
- [Asset provenance](docs/release/assets.csv)
- [Dependency rights](docs/release/third-party.md)

Source publication and deployment require the owner's authorization. The project license remains the owner's decision. Original assets were prepared with automated assistance, with product credit and authorship assigned to Mikael Kalesaran.

## Classic Edition

The desktop shell now uses classic shortcuts, a searchable Start panel, pinned/running taskbar buttons, pastel system chrome, a revised capybara and short optional system tones. See `docs/stage-evidence/classic-edition.md` for changes, provenance and verification limits. The original screenshots are historical, not captures of the Classic Edition.
