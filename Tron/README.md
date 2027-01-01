# Pleasant Places

> The lines are fallen unto me in pleasant places; yea, I have a goodly heritage.
> — Psalm 16:6

Two people are measuring the land. Each lays a line behind them as they walk, and no
line may cross another. Nobody can stop, and nobody can turn back. The last one still
walking has the round. There are twelve places, from Bethel, where Abram gave Lot the
choice of the land, to Jerusalem, where Zechariah saw a man with a measuring line in
his hand. Each has a verse of its own.

The match and the layouts are made up for the game.

Open `index.html` in any browser. There is no build step and no server.

![Pleasant Places](screenshot.png)

## How to play

You are in blue, and your neighbour is in red. You are stopped by:

- the wall round the land
- any line, your own or your neighbour's
- whatever stands in the way: wells, trees, flowers, vines, water and stone

Keep going longer than your neighbour to win the round. If you both stop together,
the round is walked again. **Three rounds win a place.** If your neighbour wins three
first, the game is over, and you can try that place again.

**Open sides.** Some places have a gap in the wall, with a pale road and arrows. Go out
there and you come in at the opposite side.

Later places are quicker, and your neighbour looks more carefully where they are going.

## Controls

| Key | Touch | Action |
|---|---|---|
| Arrows or `W` `A` `S` `D` | swipe on the land, or the pad | turn |
| `P` | ❚❚ | pause |
| `Space` or `Enter` | the button on the card | start, or go on |
| `R` | | when play has stopped: a new game from this place |

Two quick turns are both made, one after the other, so a tight turn round is safe.
There is a short count before each round and after a pause.

It plays on a phone, upright or sideways, and on any size of window.

## Scoring

| | Points |
|---|---|
| A round won | 100 |
| Each square of your line in it | 1 |
| A place won without losing a round | 150 |

A round you lose is worth nothing. Any place you have reached can be started from the
menu.

The best five scores are kept in the browser with the names you give them. Open them
with **High scores** on the menu, where the most rounds you have won in one game is too.

## Tests

```powershell
npx playwright test Tron/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
