# Locust Swarm

> And I will restore to you the years that the locust hath eaten.
> — Joel 2:25

Locusts have come up on the land. Carry the smoke pot along the bottom of the
field and puff smoke to drive them off before they land. Twelve fields, from the
Barley Field to the Restored Field, each with its own swarm and a verse from
Joel 1 and 2 (King James Version).

Open `index.html` in any browser. There is no build step and no server.

![Locust Swarm](screenshot.png)

## How to play

The swarm marches from side to side, comes down a step at each edge, and goes
faster as it thins out. If it reaches the pot you lose a life, and it starts again
from the top with whoever is left.

Locusts drop husks. A husk on the pot costs a life. The **crop** shelters you: a
husk that falls on it takes a piece instead, and your smoke goes through. Whatever
still stands at the end is worth points.

| Locust | From | Points | What to know |
|---|---|---|---|
| Green | field 1 | 10, 20 or 30 | The paler, the more it is worth. |
| Brown | field 4 | 50 | Takes two puffs. |
| Orange | field 6 | 40 | Leaps down at you. Worth double in the middle of a leap. |

Now and then a **cloud** drifts over. Puff into it for the west wind (Exodus
10:19), which clears the husks and carries the swarm back up.

## Controls

| Key | Touch or mouse | Action |
|---|---|---|
| `←` `→` or `A` `D` | ◀ ▶ | move |
| `Space` | Smoke | puff, or hold to keep puffing |
| | hold on the field | the pot follows, puffing |
| `P` | ❚❚ | pause |

It plays on a phone, upright or sideways, and on any size of window.

## Scoring

| | Points |
|---|---|
| A field saved | 100 times its number |
| Each of the 72 pieces of crop still standing | 5 |
| The first cloud in a field | 100 |
| Each life left after the last field | 500 |

You have three lives, and gain one after the fourth and eighth fields. Any field
you have reached can be started from the menu.

The best five scores are kept in the browser with the names you give them. Open
them with **High scores** on the menu.

## Tests

```powershell
npx playwright test LocustSwarm/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
