# Live Server preview repair

Date: 2026-12-07. Scope: local preview, Stage 09 regression triage. Requirements: R04.01, R04.09, R04.11. No production behavior or runtime dependency changes.

## Reproduced cause

**PASS, failure reproduced:** the running VS Code Live Server at `http://127.0.0.1:5500/` served the repository's source `index.html`. Chromium rendered zero `.shell` elements. It reported two strict module MIME errors because `src/main.js` imports CSS and a static server returned those imports as `text/css`.

The source also relies on Vite's `import.meta.glob` transformation, environment replacement and `public` asset handling. Serving the unbundled entry directly bypasses those transformations. Changing MIME types would not address the full cause.

## Repair and operating procedure

The workspace now sets `liveServer.settings.root` to `/dist`. Build with `npm run build`, then start **Go Live** from this repository folder. A previously running Live Server must be stopped and started again. Its installed implementation resolves the root only during startup; it has no configuration-change restart handler. Opening the source `index.html` with Live Server also resolves to the configured build root.

Build first. The installed extension falls back to the workspace root when its configured directory does not exist. `dist` stays ignored by git. For source edits, rebuild or run `npm run build -- --watch`. `npm run dev` remains the normal Vite development flow.

## Verification

Environment: macOS, Node 26.14.0, repository Playwright 1.65.2 Chromium, installed VS Code extension `ritwickdey.liveserver` 5.7.10 and its bundled `live-server` 2.2.0. The package and extension startup/root resolution were inspected on disk. No extension or global configuration was installed or changed.

**PASS:** isolated production build, preserving the main checkout's `dist` while concurrent motion work used it:

```sh
npm run build -- --outDir /tmp/for-poem-live-server-preview
```

**PASS:** the actual installed extension's static-serving package served that build on a temporary loopback port. Exact verification command:

```sh
node --input-type=module <<'NODE'
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
const require = createRequire(import.meta.url);
const liveServer = require('/Users/aetrna/.vscode/extensions/ritwickdey.liveserver-5.7.10/node_modules/live-server');
const server = liveServer.start({ root: '/tmp/for-poem-live-server-preview', host: '127.0.0.1', port: 0, open: false, logLevel: 0 });
if (!server.listening) await new Promise(resolve => server.once('listening', resolve));
try {
  const child = spawn(process.execPath, ['scripts/check-live-server.js', `http://127.0.0.1:${server.address().port}/`], { stdio: 'inherit' });
  process.exitCode = await new Promise(resolve => child.once('exit', resolve));
} finally {
  liveServer.shutdown();
}
NODE
```

The smoke check starts with a clean browser context. It completes welcome and Music Box, calculates `2 * (3 + 4) = 14`, reloads the restored Calculator window, loads Piano, switches to 390 × 844 and returns Home without horizontal overflow. It asserts zero browser errors, failed HTTP responses and third-party requests. No stored user data is accessed.

**PASS:** the same smoke check failed against the unrestarted source-serving port 5500, at the missing welcome heading, establishing that it detects the original failure:

```sh
node scripts/check-live-server.js http://127.0.0.1:5500/
```

**PASS:** `npx eslint scripts/check-live-server.js` and `git diff --check`.

**PASS:** `npm test`, 40 unit tests, zero failures or skips.

**NOT RUN:** full browser matrix through Live Server, physical mobile devices, backend deployment, camera/audio hardware and offline upgrade behavior. These are outside this static preview repair. The smoke check does not certify all applications or PWA acceptance gates.

**PENDING:** verification of the existing VS Code session on port 5500 after a restart. Initial native UI restart attempts did not change its running state; the editor and existing Vite terminal were preserved. The isolated package test above verifies the repaired serving layout, and the same smoke command can verify the restarted extension session.
