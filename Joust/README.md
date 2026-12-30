# As Birds Flying

> As birds flying, so will the LORD of hosts defend Jerusalem; defending also he
> will deliver it; and passing over he will preserve it.
> — Isaiah 31:5

Ravens, kites and hawks have robbed the nests of Jerusalem, and one swallow goes
after them. Come at a bird from above and it lets its egg go. Catch the egg before
it falls in the water, or before another raven finds it. Twelve places, from the
temple eaves to the pinnacle, each with a verse of its own.

The story and the layouts are made up for the game. No bird is hurt: the robbers
fly off, and the swallow goes back to its nest.

Open `index.html` in any browser. There is no build step and no server.

![As Birds Flying](screenshot.png)

## How to play

Each flap lifts the swallow a little, and between flaps it sinks. The sky joins up
at the sides. When two birds meet, **the higher one wins**. At the same height both
are sent back.

| Bird | From | What to know |
|---|---|---|
| Raven | The Temple Eaves | makes for your height |
| Kite | The Sheep Gate | tries to stay above you, so climb |
| Hawk | The Fish Gate | quick, and flaps fast |

- An egg lying on a ledge shakes when a raven is on its way for it.
- The water costs a life. In some places it rises.
- Timber ledges move, and carry what stands on them.
- After losing a life, and at the start of a place, you are sheltered for two
  seconds. The ring of light shows it. The water is still wet.

A place is clear when every bird is gone and no egg is left lying.

## Controls

| Key | Mouse or touch | Action |
|---|---|---|
| `←` `→` or `A` `D` | ◀ ▶ | steer |
| `Space`, `↑`, `W` or `Enter` | click or tap the sky, or Flap | one flap for each press |
| `P` | ❚❚ | pause |
| `R` | | when play has stopped: a new game from this place |

It plays on a phone, upright or sideways, and on any size of window. On a narrow
screen the view follows the swallow, and arrows at the edges point to the birds and
eggs out of sight.

## Scoring

| | Points |
|---|---|
| A raven | 500 |
| A kite | 750 |
| A hawk | 1000 |
| Eggs in a row | 250, 500, 750, then 1000 each |
| An egg caught in the air | 250 more |
| A place cleared with no egg lost | 1000 |
| Each life left after the last place | 2000 |

Losing an egg or a life ends the row. A raven that picked up an egg you left lying
is worth nothing itself.

You have three lives, and gain one after the fourth and eighth places. Any place you
have reached can be started from the menu.

The best five scores are kept in the browser with the names you give them. Open
them with **High scores** on the menu.

## Tests

```powershell
npx playwright test Joust/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
