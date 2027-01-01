# Hand to the Plough

> No man, having put his hand to the plough, and looking back, is fit for the
> kingdom of God.
> — Luke 9:62

A friendly ploughing match. Each team of oxen leaves a furrow behind it, and no team
may cross one. Nobody can stop, and nobody can turn back. The last team still
ploughing has the round. There are twelve fields, as Elisha was ploughing with
twelve yoke of oxen when he was called (1 Kings 19:19), and each has a verse of its
own.

The match and the layouts are made up for the game.

Open `index.html` in any browser. There is no build step and no server.

![Hand to the Plough](screenshot.png)

## How to play

Your oxen have the blue cloths, and green shoots come up in your furrow. A team is
stopped by:

- the hedge round the field
- any furrow, its own or another's
- whatever stands in the field: wells, trees, sheaves, stones, fences and pools

Keep going longer than every neighbour to win the round. If you all stop together,
the round is ploughed again. **Three rounds win a field.** If the neighbours win
three first, the game is over, and you can try that field again.

Later fields are quicker, have up to three neighbours, and the neighbours look more
carefully where they are going.

## Controls

| Key | Touch | Action |
|---|---|---|
| Arrows or `W` `A` `S` `D` | swipe on the field, or the pad | turn |
| `P` | ❚❚ | pause |
| `Space` or `Enter` | the button on the card | start, or go on |
| `R` | | when play has stopped: a new game from this field |

Two quick turns are both made, one after the other, so a tight turn round is safe.
There is a short count before each round and after a pause.

It plays on a phone, upright or sideways, and on any size of window.

## Scoring

| | Points |
|---|---|
| A round won | 100 |
| Each square you ploughed in it | 1 |
| A field won without losing a round | 150 |

A round you lose is worth nothing. Any field you have reached can be started from
the menu.

The best five scores are kept in the browser with the names you give them. Open
them with **High scores** on the menu, where your longest run of rounds is too.

## Tests

```powershell
npx playwright test LightCycles/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
