# Bringing in the Sheaves

> He that goeth forth and weepeth, bearing precious seed, shall doubtless come again
> with rejoicing, bringing his sheaves with him.
> — Psalm 126:6

Whirlwinds are carrying off the harvest. Fly a crane round the field, still them with the
beat of its wings, and bring the sheaves safely down.

![Bringing in the Sheaves](screenshot.png)

## How to play

Open `index.html` in a browser, or play it from the [game browser](../game-browser/).

| | Keyboard | Phone |
|---|---|---|
| Fly | arrow keys, or `W` `A` `S` `D` | the pad |
| Beat your wings | `Space` | Gust |
| A calm | `B` or `X` | Calm |
| Pause | `P` | ❚❚ |

Hold `Space` or Gust to keep on. `Space` also starts the game and goes on to the next field.

- **The field goes all the way round** and is wider than the screen. The map along the top
  shows all of it: yellow sheaves, white whirlwinds, red crosses for storms, and you in
  green. A sheaf that blinks is in the air.
- **Whirlwinds** come down on the nearest sheaf and lift it. Still one with a gust and its
  sheaf falls. From high up the fall would scatter it, so fly into it to catch it, then
  fly down to the ground to set it back.
- **Storms** are what whirlwinds become when they get away with a sheaf. They chase you.
  Lose every sheaf and all the whirlwinds turn into storms.
- **A calm** stills every wind in view. You have three, and get one more for each field.
- Hail, whirlwinds and storms each cost you a crane. You have three, and one more after
  every fourth field.

## Points

| | |
|---|---|
| Whirlwind or storm | 150 |
| Sheaf caught and set down | 500 |
| Each sheaf left at the end | 100 × the number of the field |

There are twelve fields, each with a verse of its own. They bring more winds, and faster
ones. Once you have reached a field you can start from it.

The top five scores are kept in your browser with your name. **High scores** on the menu
shows them.

This game used to be called Defender. See [DESIGN.md](DESIGN.md) for how it works.

## Tests

```
npx playwright test /Defender/tests
```
