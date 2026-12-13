# Circuit Overdrive — Roadmap

**Owner:** QSOL-IMC · **Project:** [Circuit Overdrive](https://github.com/QSOLKCB/Circuit-Overdrive) · **Engine:** [VANILLAJS](https://github.com/QSOLKCB/VANILLAJS)  
**Updated:** 2026-12-14 · **Licence:** Apache-2.0

> **Six cars. Several disciplines. One authoritative racing engine.**  
> Modern convenience, minimal dependencies, old-school correctness. **Correctness outranks speed.**

The release table covers the game through v1.4.0. CO-015 is the v1.5.0 candidate for owner review. [Engineering policy](AGENTS.md) · [Implemented gameplay](README.md) · [Source-bound packaging](docs/offline-release.md)

## 1. Non-negotiable project contracts

- **One simulation authority:** fixed 60 Hz tick, real VANILLAJS vehicle/collision models, deterministic AI ordering, validated race progress, explicitly normalized commands, and bounded replay records. Graphics, sound, cameras, controllers and career UI are observers or validated command producers; none may secretly advance race state.
- **Immutable provenance:** selected VANILLAJS modules and transitive dependencies are copied from an exact commit, checksummed with SHA-256, and shipped with applicable LICENSE/NOTICE. No silently tracking upstream `main`.
- **Offline-first:** native ES modules, HTML/CSS, WebGL and Web Audio. No mandatory CDN, hosted API, accounts, multiplayer service or runtime package installation. A loopback HTTP server serves native modules for local play.
- **Exact evidence:** executed versus inferred checks, exact source SHA, test commands and environments, replay/release receipts, actual browser/GPU/device coverage and honest limits.
- **Fail closed:** hostile/unknown content, invalid numerical values, unsupported controllers, tampered archives and stale replay revisions must not create false progress, payments or trust.
- **Owner-controlled releases:** work in focused PRs; no self-merges, tags, official releases or production publication without explicit owner authorization. Pages verification deploys only from approved `main`.

## 2. Released foundation

| Release | Milestone | Delivered baseline |
| --- | --- | --- |
| **v0.1.0** | CO-001 — First Ignition | Original Overdrive Speedway, Ignition GT, three laps, four-wheel physics, banked-rail stability, fixed-step controls and classification |
| **v0.2.0** | CO-002 — Pack Racing | Six independent vehicles, five seeded AI drivers, physically interacting chassis, positions and finish classification |
| **v0.3.0** | CO-003 — Scenic Overdrive | 4.51 km Redline Ridge finite mountain sprint, bridge/tunnel, shared course authority, GitHub Pages deployment and public verification |
| **v0.4.0** | CO-004 — The Speed Machine | Touring-car polish, skid marks, smoke, sparks, camera tuning, adaptive presentation and expanded procedural engine audio |
| **v0.5.0** | CO-005 — Controller Profiles | Standard gamepads, generic/digital/steering-wheel profile calibration, touch controls, and input-source-independent deterministic replay |
| **v0.6.0** | CO-006 — Arcade Certification Lab | Device diagnostics, reproducible source-stamped offline ZIP, SHA-256 receipts, endurance evidence, keyboard handling and parallel browser verification |
| **v0.6.1** | CO-MUSIC-001 — SYNTH//OVERDRIVE | Bounded Phrase Sequencer, two playable original chiptune scores and four dormant future-mode compositions, WAV/score export and checksums |
| **v0.6.2** | CO-REPLAY-001 — Replay Theatre | Source-stamped offline six-car playback, bounded seek, camera selection and verified revision compatibility |
| **v0.7.0** | CO-007 — World Overdrive Championship | Four seeded events, persistent standings, exactly-once settlement, trophy and single-event replays |
| **v0.8.0** | CO-008 — After Dark: Nightshift | Two night environments, car-mounted surface lighting, Midnight Protocol and seven browser verification jobs |
| **v0.9.0** | CO-009 — Nitro Overdrive | Nitro Skyway, three physical ramps, six-car stunt racing, measured drift charge, Nitro Pulse and v3 replay |
| **v1.0.0** | CO-010 — Rocket Overdrive | Orbital Spine, automatic surface grip, six physical rocket cars and v4 replay |
| **v1.1.0** | CO-011 — Crash Lab: The Impact Experiment | Three instrumented impact trials, physical contact receipts, component impairment and source-bound v5 replay |
| **v1.1.1** | CO-CRACK-001 — Computational Impact Panels | Deterministic per-car dents and exposed steel, exact reset, replay reconstruction and bounded WebGL updates |
| **v1.2.0** | CO-012 — Total Destruction: Last Car Standing! | Two enclosed arenas, six physical competitors, damage-aware rivals, legitimate knockouts, spectator continuation and source-bound v6 replay |
| **v1.3.0** | CO-013 — Street Rod: The Garage | Six original cosmetic vehicles, four owned bays, integer-credit transactions, verified local saves and After Hours Motor Works |
| **v1.4.0** | CO-014 — Built Not Bought | Per-car builds, physical upgrades, the Machine Shop and Proving Grounds |

**Published impact-panel baseline.** v1.1.1 is at `541ba6ca27dabe644ab23fe9a061c91dda8794a6`. [Published release](https://github.com/QSOLKCB/Circuit-Overdrive/releases/tag/v1.1.1) · [Crash Lab driving guide](docs/crash-lab.md) · [Computational panel evidence](docs/evidence/co-crack-001/README.md)

**Published Total Destruction baseline.** v1.2.0 is at `e12665b04609f40d452084a37264756a23d730da`, published by the owner on 2026-11-25. [Published release](https://github.com/QSOLKCB/Circuit-Overdrive/releases/tag/v1.2.0) · [Total Destruction guide](docs/total-destruction.md)

**Published Garage baseline.** v1.3.0 is at `1c745a90258d0f6cb968935f773354cff702b276`, published by the owner on 2026-11-25. [Published release](https://github.com/QSOLKCB/Circuit-Overdrive/releases/tag/v1.3.0) · [Garage guide](docs/garage-player-guide.md)

## 3. Completed soundtrack milestone — v0.6.1

### CO-MUSIC-001 — SYNTH//OVERDRIVE: Bounded Phrase Sequencer

**Purpose:** original, deterministic, procedural chiptune music for the *existing* races, with music scores ready for future modes without inventing playable features. This patch release is inserted before CO-007, **without renumbering the gameplay roadmap**.

**Reusable foundations:** the pinned VANILLAJS `modules/chip-audio` (four 8-bit PCM voices, SID-inspired linear ADSR and Paula-style stereo panning), `modules/soundtrack` (bounded phrase sequencing) and `modules/audio2d` (seeded integer waveform PCM). Examine their pinned contracts: `chip-audio` limits a score to **8 seconds**, `soundtrack` to **64 seconds**; neither alone is an unbounded live music backend.

**Required game-owned feature:** a **Bounded Phrase Sequencer (BPS-001)** that validates compact phrase descriptors, tracks absolute musical position, schedules sample-indexed 48 kHz PCM in bounded chunks with finite lookahead, carries envelope/filter/oscillator state correctly across chunk boundaries, and loops with no phase resets or artificial silence. A tick is **800 samples at 60 Hz**, but note boundaries may occur *inside* a tick. Use integer/fixed-point or explicitly bounded deterministic arithmetic; do not confuse bit-exact offline PCM with hardware speaker timing.

**Original soundtrack programme**

| Track | Genre / target BPM | Live assignment / future use |
| --- | --- | --- |
| **NEON HORIZON** | Synthwave × chiptune · 120 BPM | Overdrive Speedway — playable now |
| **IRON HORSEPOWER** | Industrial guitar-like chiptune · 150 BPM | Redline Ridge — playable now |
| **RASTER VELOCITY** | Tracker/demoscene chiptune · 180 BPM | Rocket Overdrive · Orbital Spine review candidate |
| **MIDNIGHT PROTOCOL** | Cyberpunk/dark chiptune · 144 BPM | After Dark (CO-008) — standalone Nightshift events in v0.8.0 |
| **DIGITAL DOMINION** | Arcade championship anthem · 120 BPM | W.O.C. (CO-007) — active since v0.7.0 |
| **STEEL RIOT** | Industrial/demolition chiptune · 150 BPM | Total Destruction (CO-012) — published in v1.2.0 |

Create distinct original melodies, bass figures, drums, harmonies and timbres. Industrial guitar-like tones may use bounded Karplus–Strong pluck, distortion and filtered power-chord synthesis. No sampled commercial recordings, existing copyrighted songs, music-generation service or runtime downloads.

**Gameplay integration:** own a separate music gain control, preserve existing master/engine/effects sliders and gesture-owned audio-device lifecycle; provide a sound-off fallback. Accept explicit race state (course, tick, countdown, overtake, split, final lap, finish) to vary arrangement at musical boundaries. Music is **read-only to simulation** and must not change physics, AI, tick timing, scores or replay results. Avoid using ambient clock or `Math.random()` for composition.

**Suggested review sequence**

1. **CO-MUSIC-001A — BPS-001 & pure synth:** bounded descriptors, deterministic ADSR/waveforms/pluck/filter, stream chunks and tests; source pin and attribution preserved.
2. **CO-MUSIC-001B — Course score & mixer:** finished Speedway/Ridge tracks, controlled music bus, adaptive cues, user settings, real-browser audio/start/pause/failure testing, static-asset closure.
3. **CO-MUSIC-001C — Future score catalogue & receipts:** four finished original tracks, development-only deterministic WAV/score exports, manifests/hashes and documentation; future modes do not appear playable before implementation.

**Acceptance gates:** equal bytes for repeated same-runtime exports; chunking/loop consistency; bounded CPU/memory/polyphony; finite unclipped samples; exact track/seed/score revision; no audible gaps at phrase transitions; no AudioContext before permitted user gesture; correct pause/blur/restart/course switching; music-disabled browser races still pass; 60 Hz physics and replay unchanged; offline ZIP and GitHub Pages verification pass; owner listening review records actual hearing rather than claims from pure tests.

**Release:** published `v0.6.1` after the three music PRs (#17–#19) merged and the final production CI passed.

## 4. Replay spectator milestone — v0.6.2

### CO-REPLAY-001 — REPLAY THEATRE: Watch, Inspect and Share

**Purpose:** turn the existing **source-stamped JSON race recordings** into a genuinely watchable, offline-first replay experience. The input recording already exists, but an offline Node classification verifier is **not** a visual replay player. This separate patch milestone follows the v0.6.1 soundtrack work and precedes CO-007 without renumbering gameplay releases.

**Core experience:** an in-game Replay Theatre entrypoint and a separately packaged browser page. Players can import a bounded `.json` replay, see the entire six-car race re-simulated with the exact game's VANILLAJS physics and AI, play/pause/restart, seek to a tick with bounded asynchronous re-simulation, select chase views or competitor follow cameras, and inspect position, lap/checkpoint and finishing classification. Exported records are shared **as files** with friends, who load them in a compatible release; no upload server, account, public storage or telemetry.

**Source authority and longevity:** version 2 recordings contain an **exact 40-hex game revision**. Verify source identity before playback; reject malformed, oversized, truncated, overlong, non-finite, or mismatched recordings before simulating. No user-supplied scripts, URL-to-file fetch, remote game code or replay-originated DOM markup. Future physics changes may make old input streams diverge: publish or retain the matching **immutable offline build** so old recordings remain watchable, and report a clear incompatible-version message rather than pretending that new physics will reproduce them. Never claim a cryptographic signature or anti-cheat property for owner-editable files.

**Deterministic spectator features:** driven by the exact same fixed-step `stepRace` and accepted recovery requests. Camera selection and playback-speed setting are presentation only. Timeline seeking resets and resimulates authoritative ticks in capped work batches; it cannot assign arbitrary car positions, edit official time or skip race gates. Once a replay finishes, the results must exactly match the independent Node verifier. Preserve source-identified replay export and make sharing workflow understandable.

**Delivery:** one focused **CO-REPLAY-001 — Replay Theatre** PR, including accessible keyboard, controller and touch-operated browser controls, static-package allowlist and source stamp, bounded-memory/error UX, Node unit tests, real-browser replay completion on both courses, compatibility checks, and GitHub Pages/public verification. Owner review controls merge, tag and publication.

**Release:** published as v0.6.2 after PR #20.

## 5. Road to v1.0.0 — gameplay expansions

**Published in v0.7.0.** CO-007 builds a four-event World Overdrive Championship on the two existing courses. Four seeds drive the established six-car simulation. The player flag settles each round, local saves retain its six-car order, and the final standings award the trophy. Digital Dominion and independent single-race Theatre exports accompany the competition. [Championship guide](docs/championship.md) · [Acceptance record](docs/co-007-acceptance.md)

| Version | Milestone | Minimum product | Acceptance boundary |
| --- | --- | --- | --- |
| **v0.7.0** | **CO-007 — WORLD OVERDRIVE CHAMPIONSHIP (W.O.C.)** | Original offline multi-event championship, deterministic points/standings/ties, persistent progress, rival identities, trophy/podium | Race results settle **once**; save/resume is validated; full championship can finish; no fabricated points or duplicate awards |
| **v0.8.0** | **CO-008 — AFTER DARK / NIGHTSHIFT** | Night variants and original illuminated racing environment with actual headlights, roadside lighting, optional visibility conditions and night score | Readable driving, deterministic race authority and measured WebGL behaviour; lighting never masks nonexistent collision geometry |
| **v0.9.0** | **CO-009 — NITRO OVERDRIVE** | Separate arcade stunt/boost discipline: drift charging, bounded nitro, ramps, jumping, air manoeuvres and original stunt track | Physically driven command path, genuine airborne states, no scoring by shortcut, finite energy/cooldowns and replay integrity |
| **v1.0.0** | **CO-010 — ROCKET OVERDRIVE / DEFY GRAVITY** | Dedicated rocket-racing mode with flight assistance, 3D traversable routes, wall/ceiling adhesion and transitions, air dodges and six-car AI | No car teleportation or fake wall riding; explicit surface-relative collision/gravity, 3D checkpoints, bounded contact and real-browser complete races |

**Published in v0.8.0.** Nightshift added car-mounted surface lighting, both night worlds and Midnight Protocol. The inaugural championship retains its four daytime events. [Nightshift acceptance and PRs](docs/co-008-acceptance.md)

**Published in v0.9.0.** Nitro Skyway introduced its own six-car stunt sprint, three physical launch decks, drift-earned acceleration, the original 160 BPM Nitro Pulse score and source-bound v3 replay. [CO-009 review and driving evidence](docs/co-009-acceptance.md)

**Published in v1.0.0.** The Gravity Engine feasibility gate demonstrated continuous wheel support from floor to wall to ceiling and back. Orbital Spine adds a six-car gravity sprint and its own controls. [Physics proof](docs/rocket-physics.md) · [Course](docs/orbital-spine.md) · [Driving guide](docs/rocket.md)

**Game influence policy:** broad arcade mechanics may evoke classic racing, stunt or rocket-racing genres, but all tracks, vehicles, music, art, brands and code must be original or independently licensed. Do not reproduce proprietary game assets or tracks. Rocket motion must be a separate mode, never overwrite grounded Speedway/Ridge physics.

## 6. After Crash Lab — panels, destruction, garage and economy

| Version | Milestone | Minimum product | Acceptance boundary |
| --- | --- | --- | --- |
| **v1.2.0 published** | **CO-012 — TOTAL DESTRUCTION** | Two original demolition arenas, six physical competitors, damage-aware AI, legitimate knockouts and complete source-bound replays | Real browser matches on both arenas, deterministic settlements and measured six-car rendering |
| **v1.3.0 published** | **CO-013 — STREET ROD: THE GARAGE** | Original buy/sell catalogue, four owned-vehicle bays, local integer credits and inventory UI | Explicit validated transactions, unique car identities, bounded save/import/export, no negative funds or unintended duplication |
| **v1.4.0** | **CO-014 — BUILT NOT BOUGHT** | Real vehicle-build variations: engine, intake, exhaust, gearing, tyres, suspension, paint, repairs, tuning and benchmark comparisons | Every fitted upgrade has a documented physical effect; no visual-only stats marketed as physical; race/replay revision tracks vehicle build |
| **v1.5.0** | **CO-015 — STREET ROD: THE UNDERGROUND** | Earnable cash/reputation, rival challenges, garages and upgrades connected to championship, racing and derby modes | Results settle once against originating career revision; abandoned practice is non-paying; no real-money economy, microtransactions or monetization |

CO-012A–F are integrated into published v1.2.0. [Six-car impact contract](docs/derby-impact.md) · [Arena contract and preview](docs/derby-arenas.md) · [Match rules](docs/derby-rules.md) · [Reusable panels](docs/computational-impact-panels.md) · [Source-bound acceptance](docs/co-012-acceptance.md)

CO-013 uses five focused owner-reviewed PRs. **A — Vehicle Registry** establishes six original cosmetic models, four explicit bays, stable owned identities and strict canonical schema admission. **B — Transaction Engine** adds validated purchases, sales, selection and retry/revision rules. **C — Save Vault** adds a separate storage slot, exclusive coordination, stale-tab detection and confirmed whole-state import. **D — After Hours Motor Works** adds the original workshop, vehicle previews and confirmed interactive transactions. **E — Garage Certification** provides browser, concurrency, native resource, legacy and offline evidence. A merged as PR #55 at `0554ec0e8bf6d7b508dfd818d35fd8b2f59a6baf`; B merged as PR #56 at `fe8f439c42f0430469510855d400dba4e6b013fa`. C merged as PR #57 at `fff96e99f1021e3147d80d726407ed75c605fa0d`. D merged as PR #58 at `d65525f11a1353f09ac859af9a09c0605888e197`. E merged as PR #59 and supplied adversarial, browser, native performance, legacy and offline certification. The first-purchase onboarding correction merged as PR #60; the owner published v1.3.0 at the exact baseline above. [Registry contract](docs/garage-registry.md) · [Transaction contract](docs/garage-transactions.md) · [Save Vault](docs/garage-save-vault.md)

CO-014 requires six focused owner-reviewed PRs: **A — Build Forge** (six stock recipes, strict compiler and physical receipts); **B — Build Registry** (independent owned builds and deliberate v1.3.0 migration); **C — Parts Counter** (mechanical parts and verified integer-credit installation); **D — Proving Grounds** (playable owned-car physics and four reproducible benchmarks); **E — Machine Shop** (workshop controls, visuals and build-bound replay); **F — Certification** (independent physical, migration, economy, browser, native GPU, legacy and offline evidence). A merged as PR #61 at `eb3b11d50ec2c92f026455d0790a79214f525242`. B merged as PR #62 at `20e0b2bf8f242901ed21a056815eaf5926af99d2`, preserving ownership through explicit migration. C merged as PR #63 at `80343db601b53df4f42071a46c377617e450d25e`, providing real physical parts and verified fitting. D merged as PR #64 at `57a30486fcf8674e30486d01dea972b8981bcccd`, providing playable owned-build tests and four measured benchmarks. E merged as PR #65 at `b03516f6c967f7fbd0ae3f07fe81433ca279621b`, including comparison-cancellation protection. The [v1.4.0 tag](https://github.com/QSOLKCB/Circuit-Overdrive/releases/tag/v1.4.0) records the Machine Shop baseline at `5e569e7c66dfccf96039d83df70ea580d32e7f5d`. [Machine Shop](docs/machine-shop.md) [Proving Grounds contract](docs/proving-ground.md) [Parts contract](docs/vehicle-parts.md) [Build Registry and migration](docs/garage-build-registry.md) Stop at each owner-review gate, then retarget dependent branches after approved merges. [Build Forge contract](docs/vehicle-builds.md)

**CO-015 candidate.** [The Underground](docs/underground.md) connects the active build and Garage wallet to Speedway, Ridge, five night rivals, a separate four-round career season using the World Overdrive calendar, and both derby arenas. A classified result settles once against the original vault revision. Ordinary practice and abandoned attempts earn nothing. An empty Garage always has a free loaner. Credits have no real-world value. Owner review and release remain pending.

Ownership is separate from physical vehicle recipes. CO-013 does not advertise performance improvements, persist race damage, award race currency or implement repairs. CO-014 and CO-015 retain those separately validated responsibilities. The future Foundries remain research, with inert versioned definitions and explicit simulation authority boundaries.

**Relevant internal donor:** [STREET-RACER](https://github.com/QSOLKCB/STREET-RACER) already implements original garage purchases, upgrades, a four-bay career, recovery jobs, validated save transactions, and a separate *Impact Arena* demonstration. Reuse **reviewed contracts**, not its distinct driving authority: preserve Circuit Overdrive's VANILLAJS simulation and exact import provenance. Cash means local fictional credits only. Car damage and repairs must be causally linked to actual vehicle state. A player must have a fair recoverable path after losing a car or funds.

## 7. Shared verification policy for every future milestone

| Gate | Required evidence |
| --- | --- |
| **Source** | Exact game HEAD and immutable upstream SHA; PR diff and preserved licences |
| **Determinism** | Accepted command/seed replay at declared runtime, stable classification and failure-path regressions |
| **Gameplay** | Real browser completion of every affected course/mode and real input-to-simulation path |
| **Input lifecycle** | Neutral arming, disconnect, blur, tab hide, touch cancel and explicit resume |
| **Physics** | Finite states, contact/geometry agreement, rails, overlaps, forward checkpoints, recovery penalties |
| **Audio** | Gesture-only enablement, mute, pause, failure, no resource leak and separation from race authority |
| **Delivery** | Deterministic allowlisted offline archive plus checksum and verified Pages subpath |
| **Performance** | Native GPU and real-device measurements identified separately from headless/software browser tests |
| **Release** | Owner play-through and sign-off; CI green at exact merge SHA; immutable tag and reviewable notes |

Review and update this document whenever milestones ship. Move entries into the **Released foundation** section only after the owner publishes that version. A future-roadmap feature must never be presented as a currently playable feature.

## 8. Longer-term research backlog (not committed to dates)
- Race Track Foundry & Level Editor, Car Creation Forge, Modifiable Cars & Game Modes.
- More original racing circuits and configurable car classes, gated by simulation and performance tests.
- Championship ghosts, race comparisons and source-bound musical score receipts.
- Optional controller hardware acceptance on real Xbox, PlayStation, retro USB, wheels/pedals, Android and iOS.
- Formal collision/transaction invariants where their proof obligations are tractable.
- Race, car, soundtrack and championship mod formats using inert data and explicit authority limits.
- Distinct audio albums and original standalone releases for the QSOL-IMC sonification programme.
- Broader platform support without a mandatory server or dependency explosion.
