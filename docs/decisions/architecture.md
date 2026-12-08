# Implementation decisions

- Use a Vite-built vanilla ES module app. The shell owns navigation and window geometry. Individual apps own their render and resource lifetimes.
- Use separate IndexedDB stores for preferences and each class of local data. Keep network adapters outside the storage interface. Only a validated projection of catalog IDs and numeric state may feed encrypted sync.
- Design the desktop around a paper-inset illustrated pond, a solid system strip and a small working dock. On phones, make home a vertical launcher with a dedicated app view and persistent navigation.
- Build the Music Box as a resumable interaction with original vector art and a short synthesized composition. Launch silently and start sound only in response to a deliberate gesture.
- Keep external services optional at runtime. Provider setup and live validation require separate access. Use the stages and acceptance matrix in the build kit as the implementation plan.

- Store imported media as tagged byte records inside IndexedDB and reconstruct Blob values at the repository boundary. This addresses the reproduced WebKit native Blob persistence failure and keeps existing Blob records readable.
- Validate virtual file edits against current store contents in the same IndexedDB read/write transaction. This prevents stale tabs from creating duplicate sibling names or overwriting a changed file record.
- Desktop widgets read local saved data only. Weather uses the explicitly enabled cached forecast and makes no widget-initiated network request. Calendar shows today's count when the user selects that widget.
