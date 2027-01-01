# Abram's Watch

> And when the fowls came down upon the carcases, Abram drove them away.
> — Genesis 15:11

God has told Abram to lay out an offering, and Abram keeps watch over it until the
sun goes down. Flocks gather in the sky, and birds peel off and swoop. Throw pebbles
to drive them away, through the twelve hours of the day (John 11:9).

The covenant is God's doing (Genesis 15:12-18), and nothing in the game earns it: the
points are only for the watch. The kinds of birds, the hours and the pebbles are made
up for the game.

Open `index.html` in any browser. There is no build step and no server.

![Abram's Watch](screenshot.png)

## Controls

| Input | Action |
|---|---|
| ← → or A D | Walk |
| Space (hold to go on) | Throw a pebble |
| Mouse or finger held on the field | Walk to it, throwing |
| P | Pause or resume |
| ◀ ▶, Throw, ❚❚ | The same on a phone or tablet |

## Rules

- Two pebbles can be in the air at once.
- Each hour has two flocks. Drive off every bird to finish it.
- Being struck by a swooping bird or a falling twig costs one of three **strengths**.
- A bird that gets past Abram spoils one of the five **pieces** of the offering. Keep
  all five through an hour and one strength comes back.
- Any hour you have reached can be started from the menu.

| Bird | Swoop | Points |
|---|---|---|
| Raven | Weaves | 10 |
| Kite, with a forked tail | Sweeps wide | 20 |
| Falcon, with narrow wings | Hangs still, then drops at you | 30 |
| Vulture, large | Slow, but follows you. Takes two pebbles | 50 |

A bird driven off in a swoop is worth **double**. Each piece kept gives 50 at the end
of the hour, and each strength left at sundown 500.

The top five scores are kept in your browser with the names you give, and can be
opened from the menu.

## Tests

From the repository root:

```
npx playwright test Galaga/tests/
```

How it works is in [DESIGN.md](DESIGN.md).
