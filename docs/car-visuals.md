# Circuit Overdrive car visuals

The Garage, touring grid and Rocket Overdrive use three different sets of
original procedural meshes. These views come from the game running in Chromium
143.0.7499.0 with SwiftShader on Linux. Each pair uses the same crop from
1600 × 900 captures. The Garage also has a closer inspection camera.

![Before and after views of Glass Comet, Ignition GT at night and Vector 27 on Orbital Spine](evidence/car-visuals/compare.webp)

The left column shows `5e569e7c66dfccf96039d83df70ea580d32e7f5d`. The right
column shows the local package stamped `81a85abd95f0db872afc53e2082704937be8b2e6`.
The [implementation on GitHub](https://github.com/QSOLKCB/Circuit-Overdrive/commit/178f39e3c7816accd5fedff474a8667dada4ba3d)
has the same Git tree, `3b9d28a14e94e474f4642add736cbeb24db50259`.
Both use VANILLAJS `9d95d74b355ec17add32db0b55f0f71130f9c004`.

## What to look for

- **Touring field** — Check the front grille, ducts and twin lamps in course
  select. Look for the slanted numbers, segmented rear lights and diffuser
  from the chase camera in Nightshift. The new rims pivot about the existing
  hubs. The deformable shell retains its original triangle data for Crash Lab
  and Total Destruction.
- **Rocket Overdrive** — Select Orbital Spine to inspect the swept canopy,
  twin exhaust rings, engine vents and wing endplates. The wheels still follow
  the original suspension points.
- **After Hours Motor Works** — Compare the lamp layouts, wheel arches,
  window frames and bonnet details across the six models. Try a different
  paint finish and wheel style on an owned car, then view it on the Proving
  Ground. The [showroom notes](garage-showroom.md) describe the mesh cache.

![Cinder Two, Lilt, Rivet Eight, Evening Line, Yardhand and Glass Comet with factory finishes](evidence/car-visuals/showroom.webp)

## Offline inspection with FOUNDRY

[Inspection results for all 30 snapshots](evidence/car-visuals/inspection.json)
include the SHA-256 of each in-memory GLB. The script builds these snapshots
directly from the render batches with vertex colours, normals and four wheel
positions. It calls FOUNDRY's `inspectGLB` and `budgetIssues`. All 30 passed.

| Car configuration | Snapshots | Triangles per complete car | Limit |
| --- | ---: | ---: | ---: |
| Garage, factory | 6 | 1,132–1,296 | 2,000 |
| Garage, performance tyres and free-flow exhaust | 6 | 1,212–1,376 | 2,000 |
| Rocket grid | 6 | 1,832–1,874 | 2,000 |
| Touring grid, day and night | 12 | 3,662–3,710 | 4,000 |

Garage and Rocket use FOUNDRY's compact profile. The touring profile raises
only the triangle limit to 4,000 to accommodate the existing deformable shell,
separate tyres and rims, livery and lights. The game also tests all 192 Garage
model, paint, tyre and exhaust combinations against a 1,400-triangle limit.

The six stock cars and workshop initially use 1,264,824 vertex-buffer bytes,
up from 788,568. The initial 41 meshes and 39 full-bay draws are unchanged.
These counts exclude the sky triangle. Native GPU frame times remain unmeasured.

### Reproduce the report

Run from the game repository. Use a fresh sibling checkout for the first two
commands or point the script at an existing copy with the same inspector.

```sh
git clone https://github.com/QSOLKCB/FOUNDRY.git ../FOUNDRY
git -C ../FOUNDRY switch --detach 366eeb755ec2dfcaad4fa8af287f48352a447064
bun scripts/inspect-cars.mjs ../FOUNDRY > /tmp/circuit-cars.json
cmp docs/evidence/car-visuals/inspection.json /tmp/circuit-cars.json
```

The script verifies the SHA-256 of `foundry/glb.js` before loading it.
Bun 1.3.3 and Node 24.24.0 produced byte-identical reports. Inspection covers
static geometry structure and resource limits. The screenshots show how the
game renders lighting, tint and shader effects. The browser loads no FOUNDRY
code or external models.
