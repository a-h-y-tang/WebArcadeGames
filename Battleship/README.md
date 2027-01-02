# A Draught of Fishes

> And so was also James, and John, the sons of Zebedee, which were partners with Simon.
> — Luke 5:10

Two boats, partners on the sea of Galilee, each keep one half of the water. You lay your
shoals in your half and the other crew lays theirs. Then take turns to cast into the other's
half, and find all their shoals before they find yours. There are twelve waters, each with
a verse from the King James Version.

Open `index.html` in any browser. There is no build step and no server.

![A Draught of Fishes](screenshot.png)

## How to play

1. **Lay your shoals.** Choose a square to lay the shoal in hand and **Turn** to lay it the
   other way. Choose a shoal already laid to move it. **Shuffle** lays them all for you.
2. Choose **Ready**.
3. **Cast** at a square of their water. You find a fish or nothing. When the last fish of a
   shoal is found, the whole shoal is shown.
4. The bars over each half show the shoals still to be found, and how long each one is.

If they find all of yours first, you lose one of three lives and try the water again.

| New | From | What to know |
|---|---|---|
| Rocks | water 5 | They are in the same places in both halves. No shoal lies on one. |
| Two nets | water 9 | Each crew casts twice a turn. |

A life comes with each of these. You can have five lives at most.

## Controls

| Key | Touch or mouse | Action |
|---|---|---|
| Arrows or `W` `A` `S` `D` | move over the board, or slide a finger | aim |
| `Space` or `Enter` | press a square | lay, move a shoal, cast |
| `R` | Turn | turn the shoal in hand |
| `Space` on open water, with all laid | Ready | start casting |
| `P` | Menu | pause |

A press counts where you let go, so you can slide to the right square, or off the board to
change your mind. It plays on a phone, upright or sideways, and on any size of window.

## Scoring

| | Points |
|---|---|
| A water won | 100 times its number |
| Each of your fish they had not found | 10 times the water's number |
| Each open square you had no need to cast at | 2 times the water's number |
| Each life left at the end of the last water | 500 |

Any water you have reached can be started from the menu.

The best five scores are kept in the browser with the names you give them. Open them
with **High scores** on the menu.

## Tests

```powershell
npx playwright test Battleship/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
