# Capybara companion engine
## Identity
One original capybara is central to the OS. Poem names it during first setup, may rename, choose accessories and personality traits. Additional capybara NPCs may appear inside games/toys/habitat, not other real users. No shared pet account or autonomous AI service. Character behavior is deterministic or seeded rule-based; no LLM. No pet death, decay, hunger punishment, distress or obligation. Affection is a cosmetic interaction metric, not a relationship score.

## State machine
Use hierarchical finite state machine: idle/wander/curious/sit/sleep/play, user interactions pet/hold/feed/bath/dress, movement walk/run/climb/land, reactive dance/peek/celebrate, gift-delivery. Explicit transition guards, priority (user action > safe system event > ambient), max duration and interruption handling. Idle uses seeded randomness and phase preference, not daily rewards. Store last safe state, outfit, toys, unlocked IDs, optional personality traits; normalize transient states to idle on restore. No clock-based penalties. Define animation assets for each state plus reduced-motion pose. Movement is bounded by desktop safe rectangle, visible window title-bar and edge geometry; recompute on layout change, pathfind simple waypoints, never capture unrelated clicks, avoid critical controls. Pet is draggable only within hit area; release or pointercancel transitions safely. Mobile companion stays in widget/room or small safe overlay, not over navigation.

## Interactions and implementation
- Pet/cuddle: click/touch/keyboard action; blink, lean, smile, soft sound if enabled.
- Feed: select snack, short eat animation; infinite starter snacks, no hunger timer.
- Bath: drag to bath or tap button, bubbles/relax, stop safely.
- Pick up/carry: pointer capture, accessible move/return; snap to ground/window edge on release.
- Dress: wardrobe layers from catalog, preview/apply, anchor matching.
- Explore/climb/sleep on windows: calculate geometry only, no DOM scraping of content. Avoid minimized/closed windows; safe reroute.
- Dance: react to explicit music/piano/game event with bounded rate, never microphone.
- Pointer/keyboard response: sample coarse in-memory activity only while app visible; never log keys, record typed text or send activity to server.
- Routine: morning/afternoon/evening/midnight state bias, no daily event system or loss.
- Toys/NPCs: habitat interactions with original toys and capybara NPCs, offline local logic; no multiplayer.
- Hidden items: preauthored exploration objects and one-time optional cosmetic unlocks, no time pressure or random daily rewards.
- Rest beside app: safe anchor and subtle idle; disable/adjust companion anytime.

## Simulation contract
Fixed logical update rate (e.g. 20 Hz), independent renderer interpolation; pause offscreen and when page hidden. Event schema pet.interaction {type, itemId?}, pet.stateChanged {from,to}, catalog.unlocked {id}; no private content. Save on meaningful state changes, throttle periodic updates. Allow test seed and fake clock. Catalog IDs stable and validated. Persist pet name locally only (not allowlisted sync; recipient may rename per device). Sync only outfit IDs, trait IDs and non-sensitive progression if enabled.

## Acceptance
All states demonstrable from dev-only debug harness, not a production fake. Test transition table, interrupt feed with close, carry across resize, window deletion while climbing, midnight behavior, long absence, pointercancel, keyboard path, low-motion and disable. Check sprite consistency at different sizes and animation transitions, no stuck state or input theft. 30-minute soak with window churn and games; confirm bounded listeners/timers/memory.
