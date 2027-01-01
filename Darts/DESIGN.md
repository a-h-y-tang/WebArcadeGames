# Jonathan's Arrows — Design

Darts 501 as archery, on 1 Samuel 20:20. The folder, the `darts-` storage keys and a
few names in the code (`scoreDart`, `throwDart`) keep the game's first name, Darts.

## Concept

A turn of darts is three darts, and Jonathan shot three arrows "as though I shot at a
mark". The skill is timing; the thought is in which bed to aim for.

## Files

| File | Holds |
|---|---|
| `rules.js` | The target, the twelve fields, wind, scoring, advice. Pure |
| `scores.js` | Everything read from or written to `localStorage` |
| `view.js` | Drawing. Given a scene, changes nothing |
| `game.js` | State, panels and controls |

## Mechanics

### Target

`scoreDart(x, y, stones)` works on a full-sized target: centre (250, 250), radius 190.

| Region | Radius, as a fraction | Value |
|---|---|---|
| Bullseye | up to 0.037 | 50, and counts as a double |
| Outer bull | up to 0.094 | 25 |
| Treble ring | 0.582 to 0.629 | number × 3 |
| Double ring | 0.953 to 1 | number × 2 |
| Elsewhere on the target | | number |

A smaller target or a wind never reaches this function: `landing()` turns the point
aimed at into a point on the full-sized target first.

### Aiming

`step(ms)` moves the line by the distance covered, folded back and forth, so it is in
the same place at any frame rate. The line starts from the same edge for every arrow,
after a rest of 250 ms in which presses are ignored: a bounced tap costs nothing.
It sweeps 30 px past the target, to leave room to aim off for wind.

### What makes a field harder

- **Speed** of the line, from 170 to 320 px a second. Classic keeps the original 360.
- **Wind**, up to 18 px. It changes each turn but is the same for the same turn of a
  field, so a field can be learnt. The vane's needle is twice the drift in length.
- **Distance**: the target is drawn at 80 to 90% of its size.
- **Stone**: some numbers count nothing. The 1 is never covered, since a count of 3
  can only be finished through it. A test checks that no count is a dead end.

### Advice

`adviceFor(stones)` works upwards from a count of 2 and finds the fewest arrows to
finish from each count. Between beds that do equally well it takes the largest one.
The outline and the message show it.

### Quivers and points

Quiver sizes come from a simulated archer who follows the advice with a random timing
error. At 45 ms (a casual player) a quiver is enough on 82 to 99% of tries, depending
on the field; at 30 ms on 97% or more. These are simulated figures, not play tests.

A field earns `100 + 10 × arrows left`. The five best runs are kept; between equals
the older stays ahead.

### States

`idle` → `running` ⇄ `paused`; `running` → `over` when a field ends. In `over` the
last arrow is shown for 900 ms, then a panel opens.

## Layout

`fitBoard()` gives the target whatever the rest of the page leaves. A short, wide
window puts everything else in a column beside it. The canvas is drawn at the
screen's own pixel density; the field and target are drawn once per field and copied.

## Saved in the browser

| Key | Holds |
|---|---|
| `darts-scores` | Up to five `{ name, score, field }` |
| `darts-name` | The last name signed |
| `darts-field` | The furthest field reached |
| `darts-best` | Fewest arrows in Classic 501, carried over from the old game |

Everything is checked when read. If storage is blocked, memory is used instead.

## Bugs fixed

- Clicking the board put the dart exactly there, so 501 could be finished with nine
  clicks. A click is now a press, timed like any other.
- Holding Space threw dart after dart.
- After a dart the line set off from where it had been, so pressing at once hit the
  same spot again.
- A bust went by without a word, and the third dart vanished as it landed.
- With browser storage blocked the game did not start.
- A damaged saved best showed as "NaN".
- The numbers were printed over the double ring.
- On a high-density screen the board was blurred.

## Assumptions

1. **A solo game**, as before: no opponent.
2. **No random wobble.** An arrow lands where the lines cross, plus the wind shown.
3. **Classic 501 has no table of names.** It has one number to beat, the fewest
   arrows; the five high scores are for runs, whose points can be compared.
4. **A run started from a later field** earns points only from there on, so it needs
   no rule of its own in the table.
5. **A run is not saved half-way.** Closing the page ends it without a score; the
   field reached is kept. A finished run left unsigned is saved under the last name.
6. **Pressing the target at a point is gone as a way to aim** (see the first bug).
