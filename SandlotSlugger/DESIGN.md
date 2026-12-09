# Sandlot Slugger — Design

## Game concept

A timing-and-placement batting contest played on a sandlot ball field at the end of a
church picnic. The pitcher works through three rounds of ten pitches; the batter reads
each pitch, lines the bat up with the ball and swings at the right moment. Good contact
sends the ball out over the fence for a home run; poor contact tops it into the dirt or
pops it up to be caught.

Nothing in the collection plays like this: the repo has aiming games (Darts, Skeet
Shooter), sliding games (Curling, Pool) and physics launchers (Artillery Duel, Lunar
Lander), but no timing game where a moving ball must be met with a swing. The whole game
turns on two numbers — *when* you swing and *where* the bat is — which is also what makes
it easy to test.

It is filed under **Sports** and, like Darts and Bowling, carries no Bible story:
`CLAUDE.md` allows sports to stay unthemed when a theme would only be decoration. The
setting is kept wholesome (a church picnic game, a hay cart in the long grass, a steeple
on the skyline) and the title screen carries Colossians 3:23 — "whatever ye do, do it
heartily" — which fits a game about putting a good swing on the ball.

## Mechanics

### The pitch

Each pitch is released at `PITCH_START_X` (right of the screen) and travels left toward
the plate at `PLATE_X`. Three pitch types differ in flight time and break:

| Pitch     | Flight time | Break (vertical drop) |
|-----------|-------------|-----------------------|
| Fastball  | fastest     | small                 |
| Changeup  | slowest     | medium                |
| Curve     | medium      | large                 |

A pitch is aimed either inside the strike zone or deliberately out of it (about one in
four). Taking a pitch costs nothing but the pitch itself, so letting junk go by is the
right read.

### Contact

Two normalised errors decide everything, and both are zero for a perfect swing:

- **Timing** `e = (ball.x - PLATE_X) / SWING_WINDOW` — positive is early, negative late.
- **Height** `h = (ball.y - batY) / BAT_REACH` — positive means the ball is below the
  bat (you top it), negative means it is above (you get under it).

`contactFor(e, h)` is a pure function:

- `|e| > 1` or `|h| > 1` → **miss**.
- quality `q = max(0, 1 - hypot(e, h))`.
- `|e| > 0.6` → **foul** (contact, but nothing to show for it).
- otherwise a **hit** with
  - `exitSpeed = MIN_EXIT + q * (MAX_EXIT - MIN_EXIT)` ft/s, and
  - `launchAngle = clamp(32 - h * 38, 4, 72)` degrees — topping the ball flattens the
    angle, getting under it pops it up.

### Flight

`flightDistance(exitSpeed, launchAngle, wind)` is the textbook range formula with a drag
factor and a wind term:

```
d = v² · sin(2θ) / G · DRAG + wind · WIND_FT
```

The animated arc is drawn to land exactly at that distance, so what you see is what was
scored. One pixel is one foot, so the fence at 330 ft sits 330 px from the plate.

### Scoring

`scoreHit(distance, angle, round)` is pure:

- `distance >= FENCE_FT` → **home run**: `10 + floor((distance - FENCE_FT) / 10)` points,
  plus **25** for landing within `TARGET_TOL` feet of the round's hay cart.
- otherwise 0 points, and the outcome is a **grounder** (launch angle under 12°) or a
  **fly out**.

Consecutive home runs build a streak multiplier (×1, ×2, then ×3 and capped there) that
is applied to the points for that swing. Any swing that is not a home run resets it.
Taken pitches leave the streak alone.

A round is 10 pitches; there are 3 rounds, each with a quicker pitcher, a different pitch
mix, a different wind and the hay cart moved further out. The game tracks score, home
runs, the longest hit and a best score in `localStorage` under `sandlot-slugger-best`.

## Controls

| Input | Action |
|---|---|
| ↑ / ↓ | raise / lower the bat |
| Mouse over the canvas | bat follows the pointer height |
| Space | swing (and start the game from the title screen) |
| Click / tap the canvas | swing at that height |
| Enter | start / restart |
| On a phone | an up/down pad for the bat and a **Swing** button; dragging the field moves the bat and a tap swings |

## State machine

`state` is `idle | running | over`. Within a running game, `phase` is:

`pitch` → (`flight` on contact) → `result` → `break` (between rounds) → `pitch`

`result` holds for `RESULT_MS`, `break` for `BREAK_MS`, both driven by the
`requestAnimationFrame` loop.

## Assumptions

Decisions taken without being able to ask, with the simpler reading chosen each time:

1. **Side-on view.** A real pitch travels toward the batter and a real hit flies out over
   the field at an angle to it. Both are drawn on the same left-right axis — the pitch
   comes in from the right, the hit goes back out to the right. This is the usual 2D
   arcade simplification and keeps one readable view.
2. **A derby, not an innings.** No balls, strikes, outs, bases or fielders to run: the
   unit of play is a pitch, and a round ends after ten of them. Scoring an innings game
   would need base-running rules that add no fun to a batting game.
3. **No penalty for a strike taken or a swing missed.** The pitch count is the only
   pressure, so the game never ends early and every session is the same length.
4. **Closed-form flight.** The landing distance comes from the range formula with a
   constant drag factor rather than a step-by-step integration with real air physics. It
   is deterministic, easy to assert on, and the drawn arc is fitted to it.
5. **One pixel = one foot**, with the fence at 330 ft for every round. Only the hay cart
   target moves outward, which keeps the field readable at 640 px wide.
6. **Seeded randomness.** Pitch type, location and whether a pitch is a ball come from a
   small seeded generator (`setSeed`), so a test can replay an identical set of pitches.
7. **Sports stay unthemed.** Per `CLAUDE.md`, no Bible story is layered over the rules;
   the setting is a wholesome church-picnic ball game and the verse on the title screen is
   about working heartily, not a reward for winning.
8. **The drawn arc is taller than life.** Horizontally one pixel is one foot, but the
   height of the flight is exaggerated (`V_EXAGGERATION`) so a 55 ft apex does not look
   like a flat line drive on a 420 px canvas. The landing point still matches the scored
   distance exactly.
9. **Bat height is continuous**, clamped a little above and below the strike zone, rather
   than three fixed high/middle/low slots — it makes the mouse and touch drag controls
   behave the way a player expects.
