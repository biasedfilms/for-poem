# Dependency and asset rights

All starter artwork and music are original to this project and were prepared with automated assistance. Project copyright and product credit belong to Mikael Kalesaran. The owner decides whether to grant a public redistribution license. Original melodies use synthesized notes; there are no imported recordings or sample packs.

| Dependency | Role | Declared package license |
|---|---|---|
| pg 8.23.1 | PostgreSQL client, server only | MIT |
| web-push 4.0.0 | Standard Web Push encryption and delivery, server only | MPL-2.0 |
| Vite 8.4.1 | Local development and static build | MIT |
| TypeScript 7.0.2 | Type checking | Apache-2.0 |
| ESLint 10.16.0 | Static analysis | MIT |
| Playwright 1.65.2 | Browser tests | Apache-2.0 |
| axe-core Playwright 4.14.1 | Accessibility tests | MPL-2.0 |

Direct versions and the resolved dependency graph are in the lockfile. Installed dependency packages carry their own notices. Node functions use the PostgreSQL and push packages through their public APIs. The browser has no third-party runtime package. Use locally available system fonts. Weather results link to Open-Meteo attribution.

`public/THIRD_PARTY_NOTICES.txt` reproduces the installed production dependency licenses and relevant build-helper notices verbatim where those files are provided. Packages without a standalone license file retain their declared license identifier and upstream repository reference. The production build refreshes that file from the locked installation. It is shipped with the static output.
