# Paul's Voyage — design notes

*"Keep up your courage, for I have faith in God that it will happen just as he
told me."* — Acts 27:25

## Concept

A top-down sailing game. You are the helmsman of a grain ship carrying Paul and
his letters west along the Mediterranean. Each **leg** of the voyage is an open
stretch of sea with a chain of **ports** that must be visited in order before the
sand in the glass runs out. The sea is strewn with **reefs**, and the **wind**
decides how fast the ship can go: no ship can sail straight into the wind, so
the whole game is about reading the wind arrow and tacking across it.

Three legs retrace Acts 27–28: Caesarea to Myra, Myra to Fair Havens on Crete,
and Crete to Malta. Finish all three and the voyage is complete.

The sailing model is the only "physics" in the game and it is deliberately a
small, readable function of one angle (see **Mechanics**), not a fluid
simulation. Everything runs on a fixed 60 Hz integer-free step so tests can
freeze the render loop and advance the world one tick at a time.

## Mechanics

### The wind

`wind.from` is the compass bearing the wind blows *from*, in degrees
(0 = north, 90 = east). It drifts slowly during a leg — each leg has a
`shiftRate` (degrees per second) and a `shiftSpan`; the wind oscillates
smoothly inside `±shiftSpan` of the leg's base bearing, so a course that was a
beam reach becomes a beat if you dawdle. Leg 3 shifts fastest.

### Sailing angles

`apparentAngle()` returns the angle between the ship's heading and the bearing
*towards* the wind's source, 0°–180°:

| Angle off the wind | Name | Speed factor |
|---|---|---|
| 0°–42° | in irons (no-go zone) | 0.10 |
| 42°–70° | close hauled | 0.45 → 0.92 (ramped) |
| 70°–120° | beam reach — fastest | 1.00 |
| 120°–180° | broad reach / running | 0.92 → 0.62 (ramped) |

`speedFactor(angle)` is a pure function of that angle, which makes it cheap to
test at the boundaries. The ship's **target speed** is
`MAX_SPEED * speedFactor(angle) * sail`, and its actual speed eases towards the
target (acceleration 40 px/s², braking 70 px/s²) so the hull has some weight.

### Sail and helm

`ship.sail` is the fraction of canvas hoisted, in four steps:
`0, 0.34, 0.67, 1`. More sail means more speed but a lazier helm — the turn
rate is `BASE_TURN * (1.35 - 0.45 * sail)` degrees per second, scaled down
again when the ship is nearly stopped (a ship with no way on cannot steer).
Threading a reef gap is therefore done under reduced sail.

### Ports, reefs and cargo

- **Ports** are visited in order. Sailing within `PORT_RADIUS` of the next port
  banks it, adds `PORT_BONUS` to the score and adds `PORT_TIME` seconds to the
  glass. Ports later in the chain do nothing until it is their turn, so you
  cannot skip ahead. Each leg starts with less glass than the course needs:
  the top-ups are what keep the voyage alive, which is what makes a clumsy
  passage lose rather than merely score badly.
- **Reefs** are circles. Touching one runs the ship aground: speed drops to
  zero, `GROUND_PENALTY` seconds are struck off the glass and the ship is
  shoved back out of the reef — bow swung outward, so that when she floats off
  she is not pointing straight back onto the shoal — and held for
  `GROUND_TICKS` before she answers the helm again. Running aground is a setback, never a death — the voyage is only
  lost when the glass empties.
- **Cargo** (floating crates of grain) is optional score, collected on contact.

### World and camera

Each leg is a world larger than the canvas (`world.w` × `world.h`). The camera
centres on the ship and clamps to the world edges, so the coast never shows a
void. The ship cannot leave the world: the hull is clamped to the bounds and
loses its way, which is also how the open-sea boundary is enforced.

### Flow

`idle` → (`startGame`) → `sailing` → (last port of the leg) → `legDone` →
(`nextLeg`) → `sailing` … → `won`, or `lost` when `timeLeft` hits zero.
Overlays carry the state; the HUD mirrors leg name, glass, score, ports banked
and the wind bearing.

## Controls

| Input | Action |
|---|---|
| **←** / **→** or **A** / **D** | turn the helm to port / starboard |
| **↑** / **W** | hoist more sail |
| **↓** / **S** | take in sail |
| Mouse / touch: press and hold on the sea | steer towards the pointer |
| **Space** or **Enter** | start the voyage / next leg |
| **P** | pause |
| **R** | restart the leg |
| On-screen **More sail** / **Less sail** buttons | sail trim without a keyboard |

## Code layout

- `index.html` — title, verse, HUD, canvas, leg picker, controls, rules.
- `style.css` — a sea-and-parchment palette shared with the other voyage games.
- `game.js` — one file, plain globals (the convention in this repo, and what the
  Playwright specs poke at):
  - **Constants** — canvas size, speeds, radii, bonuses.
  - **Leg data** — `LEGS`, each with name, verse, world size, wind base/shift,
    ports, reefs, cargo and a time allowance.
  - **State** — `state`, `ship`, `wind`, `ports`, `reefs`, `cargo`,
    `portIndex`, `timeLeft`, `score`, `legIndex`, `autoRun`.
  - **Pure helpers** — `angleDiff`, `bearingTo`, `apparentAngle`,
    `speedFactor`, `dist`.
  - **Simulation** — `simStep()` advances one 1/60 s tick: wind drift, helm,
    sail, speed easing, movement, clamping, ports, reefs, cargo, the glass.
  - **Rendering** — `draw()` paints sea, wake, swell, reefs, ports, cargo,
    ship, wind arrow and a pointer towards the next port.
  - **Input** — keyboard, pointer steering, buttons.
  - **Loop** — `frame()` on `requestAnimationFrame`, gated by `autoRun` so
    tests can run the simulation by hand.

## Assumptions

The scheduled task asked for the simpler reading wherever something was
ambiguous. These are the calls that were made:

1. **Sails trim themselves.** A real crew sets the sail angle as well as its
   area. Here `ship.sail` is area only and the speed curve assumes the sail is
   always trimmed correctly for the current angle. One axis of input is enough
   for an arcade game.
2. **No tide, current, leeway or heel.** The hull goes exactly where it points.
3. **The wind oscillates rather than gusting randomly.** A sine drift keeps
   every run reproducible, which matters because the Playwright specs assert on
   exact speeds and bearings. No `Math.random()` is used in the simulation at
   all; the legs are hand-authored, not generated.
4. **Reefs are circles and the ship is a point** for collision. Visually the
   reef is drawn as a ragged shoal around that circle.
5. **Running aground costs time, not the voyage.** A family game should not end
   a five-minute leg on one mistake, and Acts 27 is a story of everyone
   arriving safely.
6. **Geography is suggestive, not cartographic.** The ports of each leg are
   laid out to make an interesting course; distances and bearings are not to
   scale with the real Mediterranean.
7. **Three legs** is the whole voyage. The storm of Acts 27 is represented by
   the faster wind shifts and the denser reefs of leg 3, not by a separate
   weather system.
8. **Progress is not saved** beyond the best score, which is kept in
   `localStorage` under `paulsVoyage.best`.
