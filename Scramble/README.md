# Ravens of Cherith

> And it shall be, that thou shalt drink of the brook; and I have commanded the
> ravens to feed thee there.
> — 1 Kings 17:4

Fly a raven down the ravine of the brook Cherith, with bread for Elijah. Its strength
runs down all the way, and there is only one way to win it back.

![Ravens of Cherith](screenshot.png)

## How to play

Open `index.html` in a browser, or play it from the [game browser](../game-browser/).

| | Keyboard | Phone |
|---|---|---|
| Fly | arrow keys, or `W` `A` `S` `D` | the pad |
| Call | `Space` | Call |
| Drop a pebble | `B` or `X` | Drop |
| Pause | `P` | ❚❚ |

Hold Call or Drop to keep on. `Space` also starts the game and goes on to the next flight.

- **Drop pebbles on the fig trees** to shake down a meal. It gives back 22 strength.
- **Calling at a fig tree** clears it out of the way for the same points, but the figs are
  lost. The call is the safe choice, and the wrong one for a hungry raven.
- **Partridges** sit on the ground and fly straight up when you come near. **Hawks** glide
  towards you. Call to move them on, or fly round them.
- Rock, trees, birds and hunger each cost you a raven. You have three, and one more after
  every fourth flight. The next sets out from the last heap of stones you passed.

## Points

| | |
|---|---|
| Partridge | 50 |
| Fig tree | 80 |
| Hawk | 100 |
| Bread brought to Elijah | 1000, and 5 for each part of strength left |

There are twelve flights, each down a ravine of its own that is always the same. They get
longer, narrower and hungrier as the brook dries up. Once you have reached a flight you
can start from it.

The top five scores are kept in your browser with your name. **High scores** on the menu
shows them.

This game used to be called Scramble. See [DESIGN.md](DESIGN.md) for how it works.

## Tests

```
npx playwright test Scramble/
```
