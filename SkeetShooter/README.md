# A Hair's Breadth

> Among all this people there were seven hundred chosen men lefthanded; every one
> could sling stones at an hair breadth, and not miss.
> — Judges 20:16

David's men practise with the sling. A potter's cast-off clay flies up from the
corners of the field, and you break it in the air. Five misses, and the day is over.
Twelve ranges follow David from Bethlehem to Hebron, each with a verse of its own.

The practice is made up for the game; the places and the slingers are not.

Open `index.html` in any browser. There is no build step and no server.

![A Hair's Breadth](screenshot.png)

## How to play

Click or tap where a clay is. The stone is there at once, and breaks the nearest
clay in reach.

| In the air | From | What to know |
|---|---|---|
| Plate | Bethlehem | one stone |
| Cup | Ramah | smaller |
| Sparrow | Adullam | not clay; let it by |
| Jar | Mizpeh | takes two stones |

Some clays go up in pairs, and in some ranges a wind pushes them sideways.

## Controls

| Key | Mouse or touch | Action |
|---|---|---|
| arrow keys or `W` `A` `S` `D` | move the mouse | aim |
| `Space` or `Enter` | click, or tap the clay | throw |
| `P` | ❚❚ | pause |
| `R` | | when play has stopped: a new game from this range |

It plays on a phone, upright or sideways, and on any size of window.

## Scoring

| | Points |
|---|---|
| A plate | 10 |
| A cup | 20 |
| A jar | 30 |
| A hair's breadth: a hit on the very middle | twice as much |
| A sparrow | 30 lost, and the streak |
| A range with nothing missed | 300 |
| Each miss left unused after the last range | 200 |

Every five hits in a row pay more, up to four times as much. An empty throw or a
missed clay ends the streak, and each range starts a new one.

Five misses end the game. Each range you finish takes one away. Any range you have
reached can be started from the menu.

The best five scores are kept in the browser with the names you give them. Open them
with **High scores** on the menu.

## Tests

```powershell
npx playwright test SkeetShooter/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
