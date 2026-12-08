# Performance targets
Targets, not achieved measurements. Measure actual cold/warm/offline behavior; optimize misses and record exceptions.

| Metric | Target |
|---|---|
| Initial compressed JS | <=180 KiB shell/onboarding |
| Initial compressed CSS | <=60 KiB |
| First-view asset transfer | <=800 KiB excluding optional packs |
| Usable shell | <=2.5s simulated mid-tier mobile/4G, boot never blocks ready state |
| Lab web vitals | LCP <=2.5s, CLS <=0.1, interaction latency proxy <=200ms (not field INP) |
| Motion | target 60fps modern devices, stable 30fps fallback |
| Game packs | <=2 MiB each compressed excluding shared assets; justify exceptions |
| Audio | low latency, bounded voices, no stuck notes |
| Soak | 30 minutes, no growing listener/timer/object URL counts; report heap trend |
| Accessibility | no critical automated violations; manual keyboard and motion checks |

Use performance marks, browser traces, local Lighthouse or equivalent, transfer byte counts, RAF frame histogram and dev resource counters. Test quality hysteresis, 10 repeated heavy app mount/dispose cycles and 30-minute soak. Lazy decode assets, defer audio, avoid startup game downloads and polling, pause hidden rendering. Explicit PWA cache budget and pack sizes with deletion option. Bound backend reads, payloads and push fanout. No telemetry or fabricated measurement.
