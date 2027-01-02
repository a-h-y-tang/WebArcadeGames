# Clefts of the Rock

> O my dove, that art in the clefts of the rock, in the secret places of the stairs, let me
> see thy countenance.
> — Song of Solomon 2:14

Climb twelve mountains of the Bible, from Ararat to the high mountain of Revelation, one
hand at a time. Your left hand and your right hand move separately, and the only way up is
to let them take turns.

![Clefts of the Rock](screenshot.png)

## How to play

Open `index.html` in a browser, or play it from the [game browser](../game-browser/).

| | Keyboard | Phone |
|---|---|---|
| Left hand | `W` `A` `S` `D` | the blue pad |
| Right hand | arrow keys | the amber pad |
| Start, go on | `Space` or `Enter` | tap the button |
| Pause | `P`, or ❚❚ | ❚❚ |

- **Take turns.** One press moves one hand one cleft. The hands are never more than one row
  or one column apart, so bring the other hand up before you reach again. If a press cannot
  be, the game says why.
- **Going sideways** takes a stagger. Put one hand a row higher, move it over the other, then
  move the other on. The left hand never passes the right.
- **Bare rock** has no clefts. Look ahead for the way round it.
- **A cleft that turns amber** is about to fill with stones. Leave it in time. It clears again
  after a few seconds.
- **Falling stones** come down one column. A red mark at the top shows where the next will
  come.

A stone or a lost hold costs a life and three rows. You have three lives, and each summit
gives one back.

## Points

| | |
|---|---|
| Each new row | 10 |
| A summit | 500 times the number of the mountain |
| Speed | 10 for each second under two a row |

Each mountain is taller and harder than the last, with a verse of its own at the top. Once
you have reached a mountain you can start from it.

The top five scores are kept in your browser with your name. **High scores** on the menu
shows them.

See [DESIGN.md](DESIGN.md) for how it works.

## Tests

```
npx playwright test /SkyClimber/tests
```
