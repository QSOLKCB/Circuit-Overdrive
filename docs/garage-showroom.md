# AFTER HOURS MOTOR WORKS — showroom geometry

The Garage presents the six built-in catalogue models in an original low-poly,
cutaway workshop. `garage-geometry.js` authors their finite triangle batches.
`garage-scene.js` renders them through the unmodified VANILLAJS `LitRenderer`,
pinned to `9d95d74b355ec17add32db0b55f0f71130f9c004`.

The Cinder Two has a cream roof and square nose. Lilt has a short upright hatch.
Evening Line has a long, sloping grand-tourer body. Rivet Eight has a broad body
and raised striped bonnet. Yardhand has a taller cab and recessed open bed.
Glass Comet has a low wedge and split rear lamps. The Proving Ground shares
these meshes and separates the wheel batches for motion. The simulation takes
its parameters from the vehicle recipe independently of the mesh.
[See the six models and the mesh inspection results](car-visuals.md).

The workshop contains four numbered, separated storage bays, tool drawers,
industrial lights, a roller door, an unoccupied service lift and a separate
inspection platform. The open roof/front are deliberate camera cutaways. Every
stored vehicle visible in a bay corresponds to that accepted save's bay record.
The platform displays an **inspection copy**, including for an unowned catalogue
entry; it is not a fifth inventory bay or a transferable vehicle.

`createGarageScene(canvas, pixelRatio = 1)` returns `draw`, `stats` and `dispose`.
`draw({garage, modelId, ownedVehicleId, camera})` accepts the validated garage
snapshot (or null for empty bays), a built-in model ID, an optional owned ID
and `front`, `side`, `rear` or `bays`. It leaves the snapshot intact. Presets change
immediately, with no idle orbit, easing or animation clock. Narrow viewports
pull the camera back to retain the inspected model. The UI owns rendering on
selection, accepted save changes, viewport changes and context restoration.

The scene uploads all six factory finishes once. Cars with matching model,
paint, tyres and exhaust share immutable buffers. The scene caches up to 18
additional finishes and evicts only those outside the current view. Switching
cameras reuses the buffers. Each car has six batches for shell, trim, glass,
lamps, tyres and rims. Opaque tinted glass uses a vertex colour gradient.
Shadow cards use the existing analytic shadow material. Directional and ambient
lighting complement the workshop's emissive fixtures.

The initial scene uses **41 meshes, 28,746 vertices and 1,264,824 vertex-buffer
bytes**. The renderer also owns its six-float sky triangle buffer, two programs
and its context listener. A full four-bay garage plus inspection copy submits
**39 mesh draws** in addition to the sky. With all 18 extra finishes cached
the scene can retain 149 meshes. It uses the high profile.

The separate showroom canvas prevents garage context loss from changing race
authority. A lost scene stops drawing; the caller disposes it and creates a new
scene after `webglcontextrestored`, then draws the same accepted save and preview.
`dispose()` releases retained resources and is idempotent. Failed construction
also releases partial allocations. Loss or unavailability of WebGL must leave
the semantic catalogue, inventory and save controls usable.

`node --experimental-test-isolation=none --test tests/garage-scene.test.mjs`
checks distinct position geometry for all six models, nondegenerate triangles,
finite unit normals, colour and bay bounds, actual renderer allocation calls,
eight complete catalogue/camera cycles with zero new uploads, immutable input
state, upload failure cleanup, lost-context draw suppression and reconstruction.
The recording WebGL surface tests API ownership, not shader execution. Actual
packaged browser journey, screenshots and context/resource checks are recorded
separately in the CO-013D acceptance evidence. Native frame-time certification
remains CO-013E.
