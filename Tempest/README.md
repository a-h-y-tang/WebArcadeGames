# Spring Up, O Well

> Then Israel sang this song, Spring up, O well; sing ye unto it.
> — Numbers 21:17

Twelve wells named in the Bible, from Beer-lahai-roi, where God opened Hagar's eyes, to
Jacob's Well, where Jesus spoke of living water. Each has filled with creeping things.
Run round the rim and pour water down the lanes to wash them out before they climb up
to you.

The names and verses are from the Bible. The shapes of the wells and what lives in them
are made up for the game, and nothing in it earns the living water, which is a gift
(John 4:10).

Open `index.html` in any browser. There is no build step and no server.

![Spring Up, O Well](screenshot.png)

## Controls

| Input | Action |
|---|---|
| ← → or A D (hold to go on) | Go round the rim |
| Space (hold to go on) | Pour water down the lane |
| Z or Shift | Spring up, once in each well |
| Mouse or finger held on the well | Run to that lane, pouring |
| P | Pause or resume |
| ◀ ▶, Pour, Spring, ❚❚ | The same on a phone or tablet |

## Rules

- Four splashes can be on their way at once. Each washes out one creature.
- A creature that reaches the rim comes round toward you. Move away, or pour just as
  it steps into your lane. If it gets there it costs one of three **strengths**.
- **Spring up** makes the water rise and carries off everything in the well, but gives
  no points.
- Some wells are open: neither you nor the creatures can pass their ends.
- Clear a well without being struck and one lost strength comes back.
- Any well you have reached can be started from the menu.

| Creature | What it does | Points |
|---|---|---|
| Beetle | Climbs straight up | 10 |
| Clod of earth | Breaks into two beetles | 15 |
| Gecko | Changes lanes | 20 |
| Frog | Sits, then leaps | 30 |
| Brier | Leaves thorns that stop your water. Each splash cuts them back, for 2 points | 15 |

At the rim they are worth **double**. A clear well gives 5 for each lane without thorns
and 100 for an unused spring. Each strength left after the last well gives 500.

The top five scores are kept in your browser with the names you give, and can be
opened from the menu.

## Tests

From the repository root:

```
npx playwright test Tempest/tests/
```

How it works is in [DESIGN.md](DESIGN.md).
