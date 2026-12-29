# On Eagles' Wings

> Ye have seen what I did unto the Egyptians, and how I bare you on eagles' wings,
> and brought you unto myself.
> — Exodus 19:4

Israel leaves Egypt with "flocks, and herds, even very much cattle", and birds of
prey come after the lambs. Fly as an eagle and guard them through the twelve camps
of Numbers 33:5-15, from Rameses to Sinai.

The eagle and the birds are made up for the game. The camps, their order and the
verses are from the Bible.

Open `index.html` in any browser. There is no build step and no server.

![On Eagles' Wings](screenshot.png)

## How to play

The land is a ring: fly far enough one way and you are back where you began. You see
a quarter of it at most, so watch the **map** along the top. You are the green arrow,
white dots are lambs, triangles are birds, and a **yellow** dot is a lamb in danger.
A yellow arrow at the edge of the view points to it too.

Kites come down, take a lamb and climb. Send **gusts** from your wings to drive them
off. A kite that drops its lamb leaves it falling: from low down it lands safely, but
from high up you must **catch** it. Fly down to set it on the ground.

A **great wind** drives off every bird in sight. You start with three and gain one at
each camp.

| Bird | What to know |
|---|---|
| Kite, orange | Takes lambs. If it gets away at the top, the lamb is lost and it comes back as a vulture. |
| Great kite, dark red | From Marah on. Takes two gusts. |
| Vulture, black | Flies right at you. |
| Falcon, blue-grey | Comes if you take too long. Fast, and only the first three in a camp pay. |

Birds throw thorns. A thorn or a bird that touches you costs a life. From Etham on
look out for a second flock, and at three camps for an **east wind** that pushes you
and falling lambs to the left.

A camp is over when the kites and vultures are gone. Two lost lambs find their way
back at the next one. If you lose the whole flock, every kite turns on you; come
through that and the flock is gathered again.

## Controls

| Key | Touch | Action |
|---|---|---|
| Arrows or `W` `A` `S` `D` | d-pad | fly |
| `Space` | Gust | send a gust; hold for more |
| `B` | Wind | great wind |
| `P` | ❚❚ | pause |

It plays on a phone, upright or sideways, and on any size of window.

## Scoring

| | Points |
|---|---|
| A kite or a vulture | 150 |
| A falcon | 200 |
| A great kite | 250 |
| Catching a falling lamb | 500 |
| Setting it down | 500 |
| Finishing a camp | 100 × camp number × lambs still safe |

You have three lives, and gain one every 10,000 points. Any camp you have reached
can be started from the menu.

The best five scores are kept in the browser with the names you give them. Open them
with **High scores** on the menu.

## Tests

```powershell
npx playwright test PlanetDefender/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
