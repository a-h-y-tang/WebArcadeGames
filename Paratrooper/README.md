# Good Ground

> But other fell into good ground, and brought forth fruit, some an hundredfold,
> some sixtyfold, some thirtyfold.
> — Matthew 13:8

A sower has sown his field, and you keep watch from the tower with a sling. Birds
cross the sky and let go of thistledown. Turn the birds away, and stop the down
before it lands: four thistles rooted on one side choke the field. Twelve fields,
from Isaac's at Gerar to Galilee, each with a verse of its own.

The fields' layouts and flocks are made up for the game. No bird is hurt: a stone
sends it off with whatever it still carries.

Open `index.html` in any browser. There is no build step and no server.

![Good Ground](screenshot.png)

## How to play

The sling cannot reach the ground, so a thistle that lands is there to stay. It
rolls to the foot of the tower and takes root. The red mark on each side is the
fourth place, the one that chokes the field.

| Bird | From | What to know |
|---|---|---|
| Crow | Gerar | carries two thistles |
| Dove | Shechem | carries nothing; let it by |
| Swift | Goshen | small, quick and low; carries one |
| Raven | Beth-shemesh | carries three and takes two stones |

In some fields a wind carries the thistledown sideways.

## Controls

| Key | Mouse or touch | Action |
|---|---|---|
| `←` `→` or `A` `D` | move the mouse, or ◀ ▶ | turn the sling |
| `Space` or `Enter` | click or tap the sky, or Throw | throw; hold to keep throwing |
| `P` | ❚❚ | pause |
| `R` | | when play has stopped: a new game from this field |

It plays on a phone, upright or sideways, and on any size of window.

## Scoring

| | Points |
|---|---|
| Thistledown in the air | 5 |
| A crow | 20 |
| A swift | 30 |
| A raven | 50 |
| A dove | 50 lost, and the streak |
| A hundredfold harvest: no thistle rooted | 500 |
| A sixtyfold harvest: one or two rooted | 300 |
| A thirtyfold harvest: three or more | 150 |
| Each sowing left after the last field | 500 |

Every five hits in a row pay more, up to four times as much. A stone that hits
nothing ends the streak.

You have three sowings, and gain one after the fourth and eighth fields. A choked
field costs one, and is sown again with the points it began with. Any field you
have reached can be started from the menu.

The best five scores are kept in the browser with the names you give them. Open
them with **High scores** on the menu.

## Tests

```powershell
npx playwright test Paratrooper/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
