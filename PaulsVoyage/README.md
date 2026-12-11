# Paul's Voyage

*"Keep up your courage, for I have faith in God that it will happen just as he
told me."* — Acts 27:25

Take the helm of the grain ship carrying Paul west to Rome. Three legs retrace
Acts 27–28: Caesarea to Myra, Myra to Fair Havens on Crete, and Crete to Malta.
Call at every port of a leg in order before the sand in the glass runs out.

The wind decides everything. No ship can sail straight into it, so the whole
game is reading the wind arrow on the compass rose and working your way across
it — and the wind shifts while you sail, fastest of all in the northeaster of
leg three.

Open `index.html` in any browser. No build step and no server needed.

## How to play

- **Call at the ports in order.** The next port is ringed in gold, and an arrow
  at the edge of the chart points the way with the distance in leagues. Each
  port banks 250 points and tips another 9 seconds into the glass.
- **Watch your angle.** The gauge at the bottom left shows how far off the wind
  you are sailing:
  - under 42° you are **in irons** — the sails go slack and you barely move;
  - 70°–120° is a **beam reach**, the fastest point of sail;
  - dead downwind is slower than a reach, though still a fair pace.
  The red wedge on the compass rose is the no-go zone. To make ground towards a
  port upwind, **tack**: sail as close as you can on one side of the wedge, then
  swing across onto the other.
- **Trim your canvas.** Full sail is fast but the ship answers the helm slowly.
  Take in sail to turn sharply through a gap in the reefs.
- **Mind the reefs.** Touching one runs you aground: you lose all your way, six
  seconds of glass, and a moment stuck fast. It never ends the voyage — only an
  empty glass does that.
- **Pick up the crates.** Floating crates of grain are 50 points each, if they
  are worth the detour.

Finishing a leg pays 5 points for every second still left in the glass, so a
brisk passage is worth far more than a cautious one.

## Controls

| Input | Action |
|---|---|
| **←** / **→** or **A** / **D** | turn the helm to port / starboard |
| **↑** / **W** | hoist more sail |
| **↓** / **S** | take in sail |
| Mouse or touch: press and hold on the sea | steer towards the pointer |
| **Space** or **Enter** | put to sea / sail on to the next leg |
| **P** | pause |
| **R** | restart the leg |

The **More sail** / **Less sail** buttons under the chart do the same job as the
arrow keys, and the leg buttons jump straight to any leg of the voyage (which
starts its score from zero).

## The voyage

| Leg | Course | Wind | Glass |
|---|---|---|---|
| 1 | Caesarea → Sidon → the lee of Cyprus → Patara → Myra | SSW, steady | 34s |
| 2 | Myra → Rhodes → Cnidus → Cape Salmone → Fair Havens | WNW, shifting | 36s |
| 3 | Crete → the lee of Cauda → adrift on Adria → the soundings → St Paul's Bay, Malta | the northeaster, shifting hard | 38s |

The glass starts short: it is each port you call at that keeps the voyage
alive, so the ports are the fuel as well as the goal.

Your best score is kept in the browser.

## Tests

```powershell
npx playwright test PaulsVoyage/tests/
```

The specs freeze the render loop and drive the simulation a tick at a time, so
they check the sailing model itself — the speed curve at every point of sail,
the helm, tacking, ports, reefs, the glass and the camera — rather than
screenshots.

See [DESIGN.md](DESIGN.md) for how the code is put together and the assumptions
behind the sailing model.
